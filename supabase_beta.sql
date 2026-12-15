-- Run after supabase.sql and supabase_student_credit.sql.
begin;

alter table public.products add column if not exists price_won integer check (price_won >= 0);
alter table public.products add column if not exists restock_date date;
alter table public.products add column if not exists is_ice_cream boolean not null default true;
alter table public.votes add column if not exists requested_quantity integer check (requested_quantity between 0 and 20);

insert into public.surveys (id, title, active)
values ('551f98a4-1679-4a61-a0dd-d84c7654bb7a', '홍익매점 베타 아이스크림 투표', true)
on conflict (id) do nothing;

create table if not exists public.beta_ballots (
  student_id uuid primary key references public.student_profiles(user_id) on delete cascade,
  submitted_at timestamptz not null default now()
);
alter table public.beta_ballots enable row level security;
revoke all on public.beta_ballots from anon, authenticated;
grant select on public.beta_ballots to authenticated;
drop policy if exists "students can read own ballot" on public.beta_ballots;
create policy "students can read own ballot" on public.beta_ballots
for select to authenticated using (student_id = (select auth.uid()));

drop policy if exists "public can submit votes" on public.votes;
revoke insert, update, delete on public.votes from anon, authenticated;

create or replace function public.submit_beta_vote(p_choices jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  poll constant uuid := '551f98a4-1679-4a61-a0dd-d84c7654bb7a';
begin
  if not exists (select 1 from public.student_profiles where user_id = student)
    or public.is_hongik_admin() then
    raise exception '학생 계정이 필요합니다.';
  end if;
  if exists (select 1 from public.beta_ballots where student_id = student) then
    return;
  end if;
  if not exists (select 1 from public.surveys where id = poll and active
    and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) then
    raise exception '현재 투표에 참여할 수 없습니다.';
  end if;
  if jsonb_typeof(p_choices) is distinct from 'array' then
    raise exception '투표 항목을 확인해 주세요.';
  end if;
  if jsonb_array_length(p_choices) not between 1 and 3
    or (select count(distinct choice.product_id)
        from jsonb_to_recordset(p_choices) as choice(product_id uuid, purchase_intent text, quantity integer)
        join public.products p on p.id = choice.product_id and p.active and p.is_ice_cream
        where choice.purchase_intent in ('yes', 'maybe', 'no')
          and (choice.purchase_intent = 'no' or choice.quantity between 1 and 20))
       <> jsonb_array_length(p_choices) then
    raise exception '투표 항목을 확인해 주세요.';
  end if;
  insert into public.beta_ballots (student_id) values (student) on conflict do nothing;
  if found then
    insert into public.votes (survey_id, product_id, participant_id, purchase_intent, requested_quantity)
    select poll, product_id, student::text, purchase_intent, case when purchase_intent = 'no' then 0 else quantity end
    from jsonb_to_recordset(p_choices) as choice(product_id uuid, purchase_intent text, quantity integer);
  end if;
end;
$$;
revoke all on function public.submit_beta_vote(jsonb) from public, anon;
grant execute on function public.submit_beta_vote(jsonb) to authenticated;

drop policy if exists "students can create own profile" on public.student_profiles;
create policy "students can create own profile" on public.student_profiles
for insert to authenticated with check (
  (select auth.uid()) = user_id and not public.is_hongik_admin()
  and not coalesce((auth.jwt()->>'is_anonymous')::boolean, true)
);

alter table public.credit_records add column if not exists entered_by uuid;

create or replace function public.guard_credit_record()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.entered_by := auth.uid();
    if auth.uid() is not null then
      new.status := 'unpaid';
      new.paid_at := null;
      new.created_at := now();
    end if;
  elsif auth.uid() is not null and not public.is_hongik_admin() then
    if (new.id, new.student_id, new.status, new.created_at, new.paid_at, new.entered_by)
       is distinct from (old.id, old.student_id, old.status, old.created_at, old.paid_at, old.entered_by) then
      raise exception '외상 내용과 금액만 수정할 수 있습니다.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_credit_record on public.credit_records;
create trigger guard_credit_record before insert or update on public.credit_records
for each row execute function public.guard_credit_record();

drop policy if exists "students can read own credit records" on public.credit_records;
create policy "students can read own credit records" on public.credit_records
for select to authenticated using (
  (select auth.uid()) = student_id and exists (select 1 from public.beta_ballots where student_id = credit_records.student_id)
);
drop policy if exists "students can create own credit records" on public.credit_records;
create policy "students can create own credit records" on public.credit_records
for insert to authenticated with check (
  (select auth.uid()) = student_id and exists (select 1 from public.beta_ballots where student_id = credit_records.student_id)
);
drop policy if exists "students can update own unpaid credit records" on public.credit_records;
create policy "students can update own unpaid credit records" on public.credit_records
for update to authenticated
using (
  (select auth.uid()) = student_id and entered_by = student_id and status = 'unpaid'
  and exists (select 1 from public.beta_ballots where student_id = credit_records.student_id)
)
with check ((select auth.uid()) = student_id and entered_by = student_id and status = 'unpaid');

create table if not exists public.product_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references public.student_profiles(user_id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 60),
  created_at timestamptz not null default now(),
  unique (student_id, name)
);

alter table public.product_requests enable row level security;
revoke all on public.product_requests from anon, authenticated;
grant select on public.product_requests to authenticated;
grant insert (name) on public.product_requests to authenticated;
drop policy if exists "students can suggest products" on public.product_requests;
create policy "students can suggest products" on public.product_requests for insert to authenticated
with check ((select auth.uid()) = student_id and exists (select 1 from public.beta_ballots where student_id = product_requests.student_id));
drop policy if exists "admins read suggestions" on public.product_requests;
create policy "admins read suggestions" on public.product_requests for select to authenticated
using (public.is_hongik_admin());

create or replace function public.beta_demand()
returns table (name text, favorites bigint, willing bigint, conditional bigint, quantity bigint)
language sql stable set search_path = '' as $$
  select p.name, count(*),
    count(*) filter (where v.purchase_intent = 'yes'),
    count(*) filter (where v.purchase_intent = 'maybe'),
    sum(v.requested_quantity) filter (where v.purchase_intent = 'yes')
  from public.votes v
  join public.products p on p.id = v.product_id
  where v.survey_id = '551f98a4-1679-4a61-a0dd-d84c7654bb7a' and public.is_hongik_admin()
  group by p.id order by count(*) desc, p.name;
$$;
revoke all on function public.beta_demand() from public, anon;
grant execute on function public.beta_demand() to authenticated;

-- Explicit API grants for projects with opt-in table access.
grant select on public.products to anon, authenticated;
grant insert, update on public.products to authenticated;
grant select on public.stock_receipts, public.votes, public.admin_users to authenticated;

commit;
