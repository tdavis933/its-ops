-- Client pages and time off are shared records, like jobs.
alter table public.docs drop constraint scope_fits_kind;
alter table public.docs add constraint scope_fits_kind check ((kind in ('job','part','tpl','client','off') and scope='team') or (kind in ('punch','day','settings','meta') and scope<>'team'));
create or replace function public.save_doc(p_id text, p_kind text, p_data jsonb, p_base bigint, p_deleted boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s text; c public.docs; n public.docs;
begin
  if not private.is_member() then raise exception 'not a member' using errcode='42501'; end if;
  s := case when p_kind in ('job','part','tpl','client','off') then 'team' else auth.uid()::text end;
  perform pg_advisory_xact_lock(74201);
  select * into c from public.docs d where d.scope=s and d.id=p_id;
  if not found then
    insert into public.docs(scope,id,kind,data,deleted) values(s,p_id,p_kind,p_data,p_deleted) returning * into n;
  elsif c.deleted=p_deleted and (p_deleted or c.data=p_data) then
    n := c;
  elsif c.rev is distinct from p_base then
    return jsonb_build_object('ok',false,'rev',c.rev,'data',c.data,'deleted',c.deleted,'by',c.updated_by);
  else
    update public.docs d set data=case when p_deleted then d.data else p_data end, deleted=p_deleted where d.scope=s and d.id=p_id returning * into n;
  end if;
  return jsonb_build_object('ok',true,'rev',n.rev);
end $$;
create or replace function public.payroll_input(p_from date, p_to date) returns jsonb language sql stable security definer set search_path='' as $$
  with c as (select tz from private.report_config),
  pu as (select d.id, d.scope, d.data, (to_timestamp((d.data->>'in')::numeric/1000) at time zone c.tz)::date as day from public.docs d, c
         where d.kind='punch' and not d.deleted and coalesce(d.data->>'sample','')<>'true' and d.data ? 'in')
  select jsonb_build_object('tz',(select tz from c),
    'people',(select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',name,'active',active) order by name),'[]') from public.members),
    'emails',(select coalesce(jsonb_agg(u.email order by u.email),'[]') from public.members m join auth.users u on u.id=m.user_id where m.active),
    'punches',(select coalesce(jsonb_agg(pu.data||jsonb_build_object('id',pu.id,'who',pu.scope,'name',coalesce(m.name,'Former user'))),'[]') from pu left join public.members m on m.user_id::text=pu.scope where pu.day between p_from and p_to),
    'days',(select coalesce(jsonb_agg(jsonb_build_object('who',scope,'day',substr(id,5))),'[]') from public.docs where kind='day' and not deleted and substr(id,5) between p_from::text and p_to::text),
    'off',(select coalesce(jsonb_agg(data),'[]') from public.docs where kind='off' and not deleted and data->>'from'<=p_to::text and data->>'to'>=p_from::text),
    'jobs',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'client',data->>'client','type',data->>'type','log',coalesce(data->'log','[]'),'used',coalesce(data->'used','[]'))),'[]') from public.docs d where kind='job' and not deleted and coalesce(data->>'sample','')<>'true'
      and (exists(select 1 from pu where pu.data->>'job'=d.id and pu.day between p_from and p_to) or exists(select 1 from jsonb_array_elements(coalesce(d.data->'log','[]')) e where e->>'d' between p_from::text and p_to::text)))) $$;
