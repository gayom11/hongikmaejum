-- 홍익매점 초기 데이터베이스 설정
-- Supabase 대시보드 > SQL Editor에서 전체 실행하세요.
create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  emoji text default '🍦',
  stock_count integer not null default 0 check (stock_count >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.stock_receipts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null default '아이스크림 수요조사',
  active boolean not null default false,
  starts_at timestamptz default now(),
  ends_at timestamptz
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  participant_id text not null,
  purchase_intent text not null check (purchase_intent in ('yes','maybe','no')),
  created_at timestamptz not null default now(),
  unique (survey_id, product_id, participant_id)
);

-- 상품 입고 등록: 입고 이력을 남기고 현재 재고에 더합니다.
create or replace function public.receive_stock(p_product_id uuid, p_quantity integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception '입고 수량은 1개 이상이어야 합니다.';
  end if;
  insert into public.stock_receipts(product_id, quantity) values (p_product_id, p_quantity);
  update public.products set stock_count = stock_count + p_quantity, updated_at = now()
  where id = p_product_id;
end;
$$;

-- 최초 상품 예시. 실제 운영 전 매점 판매 상품과 기준 수량으로 수정하세요.
insert into public.products(name, description, emoji, stock_count, low_stock_threshold, sort_order)
values
 ('메로나','75ml','🍈',0,5,1),
 ('월드콘','바닐라·초코 등','🍦',0,5,2),
 ('빵빠레','바닐라','🍨',0,5,3),
 ('설레임','밀크·커피 등','🥤',0,5,4),
 ('스크류바','딸기·사과','🍓',0,5,5),
 ('누가바','초코 코팅','🍫',0,5,6)
on conflict (name) do nothing;

insert into public.surveys(title,active)
select '홍익매점 아이스크림 수요조사', true
where not exists (select 1 from public.surveys where active = true);

-- 관리자 계정 허용 목록: Supabase Auth에서 만든 관리자 계정의 UID만 등록합니다.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_hongik_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

alter table public.products enable row level security;
alter table public.surveys enable row level security;
alter table public.votes enable row level security;
alter table public.stock_receipts enable row level security;
alter table public.admin_users enable row level security;

create policy "public can read active products" on public.products
for select to anon, authenticated using (active = true);
create policy "admins can manage products" on public.products
for all to authenticated using (public.is_hongik_admin()) with check (public.is_hongik_admin());

create policy "public can read active surveys" on public.surveys
for select to anon, authenticated using (active = true);
create policy "public can submit votes" on public.votes
for insert to anon, authenticated with check (true);
create policy "admins can read votes" on public.votes
for select to authenticated using (public.is_hongik_admin());

create policy "admins can read receipts" on public.stock_receipts
for select to authenticated using (public.is_hongik_admin());
create policy "admins can insert receipts" on public.stock_receipts
for insert to authenticated with check (public.is_hongik_admin());

create policy "admins can read own admin entry" on public.admin_users
for select to authenticated using (user_id = auth.uid());

-- 입고 RPC 내부에서도 관리자 여부를 검사합니다.
create or replace function public.receive_stock(p_product_id uuid, p_quantity integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_hongik_admin() then
    raise exception '관리자 권한이 필요합니다.';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception '입고 수량은 1개 이상이어야 합니다.';
  end if;
  insert into public.stock_receipts(product_id, quantity) values (p_product_id, p_quantity);
  update public.products set stock_count = stock_count + p_quantity, updated_at = now()
  where id = p_product_id;
end;
$$;

revoke all on function public.receive_stock(uuid, integer) from public, anon;
grant execute on function public.receive_stock(uuid, integer) to authenticated;
