create table private.report_config(
  one boolean primary key default true check (one),
  anchor date not null,             -- any payroll Monday
  send_hour int not null default 7, -- local time
  tz text not null default 'America/Los_Angeles',
  sender text                       -- filled in once the sending address is verified
);
insert into private.report_config(anchor) values ('2027-01-04');
create table private.report_log(
  key text primary key, tries int not null default 0, claimed_at timestamptz, sent_at timestamptz, error text
);
create function public.report_settings() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('anchor',c.anchor,'today',(now() at time zone c.tz)::date,'sender',c.sender,
    'last',(select jsonb_build_object('key',l.key,'sent',l.sent_at,'error',l.error) from private.report_log l order by coalesce(l.sent_at,l.claimed_at) desc nulls last limit 1))
  from private.report_config c $$;
create function public.report_admin(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.members where user_id=p_user and active and role='admin') $$;
create function public.report_key_ok(p_key text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from vault.decrypted_secrets where name='report_key' and decrypted_secret=p_key) $$;
create function public.payroll_input(p_from date, p_to date) returns jsonb language sql stable security definer set search_path='' as $$
  with c as (select tz from private.report_config),
  pu as (select d.id, d.scope, d.data, (to_timestamp((d.data->>'in')::numeric/1000) at time zone c.tz)::date as day from public.docs d, c
         where d.kind='punch' and not d.deleted and coalesce(d.data->>'sample','')<>'true' and d.data ? 'in')
  select jsonb_build_object('tz',(select tz from c),
    'people',(select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',name,'active',active) order by name),'[]') from public.members),
    'emails',(select coalesce(jsonb_agg(u.email order by u.email),'[]') from public.members m join auth.users u on u.id=m.user_id where m.active),
    'punches',(select coalesce(jsonb_agg(pu.data||jsonb_build_object('id',pu.id,'who',pu.scope,'name',coalesce(m.name,'Former user'))),'[]') from pu left join public.members m on m.user_id::text=pu.scope where pu.day between p_from and p_to),
    'days',(select coalesce(jsonb_agg(jsonb_build_object('who',scope,'day',substr(id,5))),'[]') from public.docs where kind='day' and not deleted and substr(id,5) between p_from::text and p_to::text),
    'jobs',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'client',data->>'client','type',data->>'type','log',coalesce(data->'log','[]'),'used',coalesce(data->'used','[]'))),'[]') from public.docs d where kind='job' and not deleted and coalesce(data->>'sample','')<>'true'
      and (exists(select 1 from pu where pu.data->>'job'=d.id and pu.day between p_from and p_to) or exists(select 1 from jsonb_array_elements(coalesce(d.data->'log','[]')) e where e->>'d' between p_from::text and p_to::text)))) $$;
-- One sender at a time, and never twice for the same payroll Monday.
create function public.report_claim(p_key text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  insert into private.report_log as l(key,tries,claimed_at) values(p_key,1,now())
  on conflict (key) do update set tries=l.tries+1, claimed_at=now(), error=null where l.sent_at is null and (l.error is not null or l.claimed_at is null or l.claimed_at<now()-interval '10 minutes');
  return found;
end $$;
create function public.report_done(p_key text, p_error text) returns void language sql security definer set search_path='' as $$
  insert into private.report_log as l(key,claimed_at,sent_at,error) values(p_key,now(),case when p_error is null then now() end,p_error)
  on conflict (key) do update set sent_at=case when p_error is null then now() else l.sent_at end, error=p_error where l.sent_at is null $$;
do $$ declare f text; begin
  foreach f in array array['report_settings()','report_admin(uuid)','report_key_ok(text)','payroll_input(date,date)','report_claim(text)','report_done(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated',f); execute format('grant execute on function public.%s to service_role',f);
  end loop; end $$;
-- Runs every 15 minutes on Mondays. Only acts on a payroll Monday, from the send hour until noon, until one report has gone out.
create function private.report_due(p_now timestamptz default now()) returns text language sql stable security definer set search_path='' as $$
  select 'payroll-'||(p_now at time zone c.tz)::date from private.report_config c
  where ((p_now at time zone c.tz)::date - c.anchor)%14=0 and (p_now at time zone c.tz)::date>=c.anchor
    and extract(hour from p_now at time zone c.tz)>=c.send_hour and extract(hour from p_now at time zone c.tz)<12
    and not exists(select 1 from private.report_log l where l.key='payroll-'||(p_now at time zone c.tz)::date and (l.sent_at is not null or l.tries>=8)) $$;
revoke all on function private.report_due(timestamptz) from public, anon, authenticated;
