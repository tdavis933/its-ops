-- Lets the app show when a person's own daily reports went out, and admins when payroll did.
create or replace function public.report_status() returns jsonb language sql stable security definer set search_path='' as $$
  select case when not private.is_member() then '{}'::jsonb else jsonb_build_object(
    'daily',(select coalesce(jsonb_object_agg(substr(x.id,5),jsonb_build_object('sent',(extract(epoch from l.sent_at)*1000)::bigint,'error',l.error is not null,'tries',l.tries)),'{}')
      from public.docs x join private.report_log l on l.key='daily-'||x.scope||'-'||substr(x.id,5)||'-'||md5(left(x.data->>'rep',20000))
      where x.kind='day' and not x.deleted and x.scope=(select auth.uid())::text and x.data ? 'rep'),
    'payroll',case when public.report_admin((select auth.uid())) then (select coalesce(jsonb_object_agg(substr(l.key,9),(extract(epoch from l.sent_at)*1000)::bigint),'{}')
      from private.report_log l where l.key ~ '^payroll-\d{4}-\d\d-\d\d$' and l.sent_at is not null) else '{}'::jsonb end) end $$;
revoke all on function public.report_status() from public, anon;
grant execute on function public.report_status() to authenticated;
