-- 주방 태블릿 앱. 다른 앱과 같은 프로젝트를 쓰므로 이름 앞에 kitchen_ 을 붙인다.

-- 접근을 허락한 계정. 여기에 없는 계정은 로그인해도 아무것도 볼 수 없다.
create table public.kitchen_members (
  user_id uuid primary key references auth.users (id) on delete cascade
);
create table public.kitchen_shopping (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name text not null,
  checked boolean not null default false,
  checked_at bigint not null default 0,
  created_at timestamptz not null default now()
);
create table public.kitchen_recipes (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  title text not null,
  category text not null default '기타',
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  favorite boolean not null default false,
  last_used bigint not null default 0,
  source text not null default '',
  created_at timestamptz not null default now()
);

alter table public.kitchen_members enable row level security;
alter table public.kitchen_shopping enable row level security;
alter table public.kitchen_recipes enable row level security;

revoke all on public.kitchen_members, public.kitchen_shopping, public.kitchen_recipes from anon, authenticated;
grant select on public.kitchen_members to authenticated;
grant select, insert, update, delete on public.kitchen_shopping, public.kitchen_recipes to authenticated;

create policy "own membership" on public.kitchen_members
  for select to authenticated using (user_id = (select auth.uid()));

create function public.kitchen_is_member() returns boolean
language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.kitchen_members where user_id = (select auth.uid())) $$;
revoke execute on function public.kitchen_is_member() from public, anon;
grant execute on function public.kitchen_is_member() to authenticated;

create policy "members only" on public.kitchen_shopping
  for all to authenticated
  using ((select public.kitchen_is_member())) with check ((select public.kitchen_is_member()));
create policy "members only" on public.kitchen_recipes
  for all to authenticated
  using ((select public.kitchen_is_member())) with check ((select public.kitchen_is_member()));

alter publication supabase_realtime add table public.kitchen_shopping, public.kitchen_recipes;
