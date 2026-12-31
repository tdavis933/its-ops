-- Daily report: submitting a day saves the report text with it. This finds new ones and has the server email them.
-- A two minute wait leaves time to undo. The same text is never sent twice; a changed one goes out marked as updated.
create or replace function private.daily_due_rows() returns table(key text, day text, body text, who text, again boolean) language sql stable security definer set search_path='' as $$
  with d as (select x.scope, substr(x.id,5) as day, left(x.data->>'rep',20000) as body, 'daily-'||x.scope||'-'||substr(x.id,5)||'-' as pre, x.updated_at
             from public.docs x where x.kind='day' and not x.deleted and coalesce(btrim(x.data->>'rep'),'')<>'' and x.updated_at<now()-interval '2 minutes' and x.updated_at>now()-interval '3 days')
  select d.pre||md5(d.body), d.day, d.body, coalesce(m.name,'Former user'), exists(select 1 from private.report_log l where l.key like d.pre||'%' and l.sent_at is not null)
  from d join public.members m on m.user_id::text=d.scope and m.active
  where not exists(select 1 from private.report_log l where l.key=d.pre||md5(d.body) and (l.sent_at is not null or l.tries>=8 or l.claimed_at>now()-interval '5 minutes'*greatest(l.tries,1))) $$;
create or replace function public.daily_due() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('sender',c.sender,'only_to',c.only_to,
    'emails',(select coalesce(jsonb_agg(u.email order by u.email),'[]') from public.members m join auth.users u on u.id=m.user_id where m.active),
    'rows',(select coalesce(jsonb_agg(to_jsonb(r) order by r.day),'[]') from private.daily_due_rows() r))
  from private.report_config c $$;
revoke all on function private.daily_due_rows() from public, anon, authenticated;
revoke all on function public.daily_due() from public, anon, authenticated;
grant execute on function public.daily_due() to service_role;
do $do$
declare f text := pg_get_functiondef('public.report_settings()'::regprocedure); g text;
begin
  g := replace(f, 'from private.report_log l order by', $a$from private.report_log l where l.key like 'payroll-%' order by$a$);
  if g <> f then execute g; end if;
end $do$;
