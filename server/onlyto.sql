-- While only_to is set, reports go to that one address instead of every user. Clear it once the sending domain is verified.
alter table private.report_config add column if not exists only_to text;
do $do$
declare f text := pg_get_functiondef('public.report_settings()'::regprocedure); g text;
begin
  if f like '%only_to%' then return; end if;
  g := replace(f, $a$'sender',c.sender$a$, $a$'sender',c.sender,'only_to',c.only_to$a$);
  if g = f then raise exception 'nothing replaced'; end if;
  execute g;
end $do$;
