-- Run after supabase_beta.sql. Existing Auth UUIDs and ledger rows are preserved.
begin;

alter table public.student_profiles alter column student_number drop not null;
alter table public.student_profiles add column if not exists login_id text unique
  check (login_id ~ '^[a-z0-9_]{4,20}$');

drop policy if exists "students can create own profile" on public.student_profiles;
revoke insert on public.student_profiles from anon, authenticated;

-- Provision the profile in the same transaction as Auth signup.
create or replace function public.create_hongik_student_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_name text := btrim(new.raw_user_meta_data ->> 'student_name');
begin
  if new.email ~ '^[a-z0-9_]{4,20}@students[.]hongik[.]invalid$' then
    if student_name is null or char_length(student_name) not between 2 and 20 then
      raise exception '학생 이름은 2~20자로 입력해 주세요.';
    end if;
    insert into public.student_profiles (user_id, login_id, name)
    values (new.id, split_part(new.email, '@', 1), student_name);
  end if;
  return new;
end;
$$;

revoke all on function public.create_hongik_student_profile() from public, anon, authenticated;
drop trigger if exists create_hongik_student_profile on auth.users;
create trigger create_hongik_student_profile
after insert on auth.users
for each row execute function public.create_hongik_student_profile();

commit;
