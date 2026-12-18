-- Add notices and staff-only individual voting details without modifying existing records.
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 100),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
grant select, insert, update on public.notices to authenticated;
create policy "students can read active notices" on public.notices
  for select to authenticated using (active);
create policy "staff can read all notices" on public.notices
  for select to authenticated using ((select public.is_hongik_admin()));
create policy "staff can publish notices" on public.notices
  for insert to authenticated with check ((select public.is_hongik_admin()));
create policy "staff can update notices" on public.notices
  for update to authenticated using ((select public.is_hongik_admin()))
  with check ((select public.is_hongik_admin()));

create or replace function public.staff_vote_details()
returns table (
  vote_id uuid,
  product_name text,
  login_id text,
  student_name text,
  purchase_intent text,
  requested_quantity integer,
  created_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select v.id, p.name, coalesce(s.login_id, s.student_number), s.name,
         v.purchase_intent, v.requested_quantity, v.created_at
  from public.votes v
  join public.products p on p.id = v.product_id
  left join public.student_profiles s on s.user_id::text = v.participant_id
  where v.survey_id = '551f98a4-1679-4a61-a0dd-d84c7654bb7a'
    and public.is_hongik_admin()
  order by v.created_at desc, v.id;
$$;
revoke all on function public.staff_vote_details() from public, anon;
grant execute on function public.staff_vote_details() to authenticated;
