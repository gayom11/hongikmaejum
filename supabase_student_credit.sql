-- 홍익매점 학생 계정 + 외상 기록장 추가 설정
-- 기존 Supabase 프로젝트에서 SQL Editor에 이 파일 전체를 한 번 실행하세요.
-- 학생은 익명 Auth 계정으로 등록되므로 Supabase Authentication에서 Anonymous Sign-Ins를 켜야 합니다.

create table if not exists public.student_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  student_number text not null unique check (student_number ~ '^[0-9]{4,10}$'),
  name text not null check (char_length(name) between 2 and 20),
  created_at timestamptz not null default now()
);

create table if not exists public.credit_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(user_id) on delete cascade,
  description text not null check (char_length(description) between 1 and 120),
  amount integer not null check (amount > 0),
  status text not null default 'unpaid' check (status in ('unpaid','paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists credit_records_student_created_idx
on public.credit_records(student_id, created_at desc);

alter table public.student_profiles enable row level security;
alter table public.credit_records enable row level security;

revoke all on public.student_profiles from anon, authenticated;
revoke all on public.credit_records from anon, authenticated;
grant select, insert on public.student_profiles to authenticated;
grant select, insert, update on public.credit_records to authenticated;

drop policy if exists "students can read own profile" on public.student_profiles;
create policy "students can read own profile" on public.student_profiles
for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "students can create own profile" on public.student_profiles;
create policy "students can create own profile" on public.student_profiles
for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "admins can read all student profiles" on public.student_profiles;
create policy "admins can read all student profiles" on public.student_profiles
for select to authenticated using (public.is_hongik_admin());

drop policy if exists "students can read own credit records" on public.credit_records;
create policy "students can read own credit records" on public.credit_records
for select to authenticated using ((select auth.uid()) = student_id);

drop policy if exists "admins can read all credit records" on public.credit_records;
create policy "admins can read all credit records" on public.credit_records
for select to authenticated using (public.is_hongik_admin());

drop policy if exists "students can create own credit records" on public.credit_records;
create policy "students can create own credit records" on public.credit_records
for insert to authenticated with check ((select auth.uid()) = student_id);

drop policy if exists "admins can create credit records" on public.credit_records;
create policy "admins can create credit records" on public.credit_records
for insert to authenticated with check (public.is_hongik_admin());

drop policy if exists "admins can update credit records" on public.credit_records;
create policy "admins can update credit records" on public.credit_records
for update to authenticated
using (public.is_hongik_admin())
with check (public.is_hongik_admin());

-- 공개 API의 권한은 RLS 정책으로 제한됩니다. 관리자 계정만 외상 결제 상태를 수정할 수 있습니다.

-- 학생은 본인이 등록한 미결제 외상만 수정할 수 있습니다.
-- 결제 상태 변경은 계속 관리자만 할 수 있습니다.
drop policy if exists "students can update own unpaid credit records" on public.credit_records;
create policy "students can update own unpaid credit records" on public.credit_records
for update to authenticated
using ((select auth.uid()) = student_id and status = 'unpaid')
with check ((select auth.uid()) = student_id and status = 'unpaid');
