create or replace function private.daily_tick() returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from private.daily_due_rows()) then return; end if;
  perform net.http_post(url:='https://tomyinpsubnbbnwxibgh.supabase.co/functions/v1/daily-report', body:='{}'::jsonb,
    headers:=jsonb_build_object('Content-Type','application/json','x-report-key',(select decrypted_secret from vault.decrypted_secrets where name='report_key')), timeout_milliseconds:=30000);
end $$;
revoke all on function private.daily_tick() from public, anon, authenticated;
select cron.schedule('daily-report','*/2 * * * *','select private.daily_tick()');
