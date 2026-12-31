-- Only the public oracle revision and immutable GitHub commit are mirrored.
begin;
create table public.trent_config_v1 (
  singleton boolean primary key default true check (singleton),
  revision integer not null check (revision > 0),
  git_commit text not null check (git_commit ~ '^[a-f0-9]{40}$')
);
alter table public.trent_config_v1 enable row level security;
revoke all on table public.trent_config_v1 from public, anon, authenticated;
grant select on table public.trent_config_v1 to anon;
create policy trent_public_read on public.trent_config_v1 for select to anon using (true);
notify pgrst, 'reload schema';
commit;
