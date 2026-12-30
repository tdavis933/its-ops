create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'report_key','Lets the database ask for the payroll report');
create function private.report_tick() returns void language plpgsql security definer set search_path='' as $$
begin
  if private.report_due() is null then return; end if;
  perform net.http_post(url:='https://tomyinpsubnbbnwxibgh.supabase.co/functions/v1/payroll-report', body:='{}'::jsonb,
    headers:=jsonb_build_object('Content-Type','application/json','x-report-key',(select decrypted_secret from vault.decrypted_secrets where name='report_key')), timeout_milliseconds:=30000);
end $$;
revoke all on function private.report_tick() from public, anon, authenticated;
select cron.schedule('payroll-report','*/15 13-20 * * 1','select private.report_tick()');
