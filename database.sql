create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create table public.members(
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'tech' check (role in ('admin','tech')),
  active boolean not null default true
);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;
grant select on public.members to authenticated;
create function private.is_member() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.members m where m.user_id=(select auth.uid()) and m.active) $$;
revoke all on function private.is_member() from public, anon;
grant execute on function private.is_member() to authenticated;
create policy "members see the team" on public.members for select to authenticated using ((select private.is_member()));
create sequence private.doc_rev;
create table public.docs(
  scope text not null,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  kind text not null,
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) < 1000000),
  deleted boolean not null default false,
  rev bigint not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key(scope,id),
  constraint scope_fits_kind check ((kind in ('job','part','tpl') and scope='team') or (kind in ('punch','day','settings','meta') and scope<>'team'))
);
create index docs_rev on public.docs(rev);
alter table public.docs enable row level security;
revoke all on public.docs from anon, authenticated;
grant select, insert, update on public.docs to authenticated;
create policy "read shared, own, and team time" on public.docs for select to authenticated
  using ((select private.is_member()) and (scope='team' or scope=(select auth.uid())::text or kind in ('punch','day')));
create policy "add shared or own" on public.docs for insert to authenticated
  with check ((select private.is_member()) and (scope='team' or scope=(select auth.uid())::text));
create policy "change shared or own" on public.docs for update to authenticated
  using ((select private.is_member()) and (scope='team' or scope=(select auth.uid())::text))
  with check ((select private.is_member()) and (scope='team' or scope=(select auth.uid())::text));
create table private.docs_history(
  n bigint generated always as identity primary key,
  scope text, id text, kind text, data jsonb, deleted boolean, rev bigint, updated_at timestamptz, updated_by uuid
);
create index docs_history_doc on private.docs_history(scope,id,rev);
-- Saves are numbered one at a time so a device can ask for "everything after number N" and never miss one.
create function private.stamp_doc() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(74201);
  new.rev := nextval('private.doc_rev'); new.updated_at := now(); new.updated_by := auth.uid();
  if tg_op='UPDATE' then
    insert into private.docs_history(scope,id,kind,data,deleted,rev,updated_at,updated_by)
    values(old.scope,old.id,old.kind,old.data,old.deleted,old.rev,old.updated_at,old.updated_by);
  end if;
  return new;
end $$;
revoke all on function private.stamp_doc() from public, anon, authenticated;
create trigger stamp before insert or update on public.docs for each row execute function private.stamp_doc();
-- Saves only if nobody else changed the record since the device last saw it. Otherwise hands back the current copy to be merged.
create function public.save_doc(p_id text, p_kind text, p_data jsonb, p_base bigint, p_deleted boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s text; c public.docs; n public.docs;
begin
  if not private.is_member() then raise exception 'not a member' using errcode='42501'; end if;
  s := case when p_kind in ('job','part','tpl') then 'team' else auth.uid()::text end;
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
revoke all on function public.save_doc(text,text,jsonb,bigint,boolean) from public, anon;
grant execute on function public.save_doc(text,text,jsonb,bigint,boolean) to authenticated;
alter publication supabase_realtime add table public.docs;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('files','files',false,31457280,array['application/pdf','image/jpeg']);
create policy "its files read" on storage.objects for select to authenticated using (bucket_id='files' and (select private.is_member()));
create policy "its files add" on storage.objects for insert to authenticated with check (bucket_id='files' and (select private.is_member()));
create policy "its files remove" on storage.objects for delete to authenticated using (bucket_id='files' and (select private.is_member()));
