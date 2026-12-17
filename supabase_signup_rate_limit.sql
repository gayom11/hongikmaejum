create table if not exists public.signup_rate_limits (
  window_started_at timestamptz primary key,
  attempts integer not null check (attempts > 0)
);
alter table public.signup_rate_limits enable row level security;
revoke all on public.signup_rate_limits from anon, authenticated, public;
grant select, insert, update, delete on public.signup_rate_limits to service_role;

create or replace function public.reserve_hongik_signup()
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  signup_window timestamptz := date_bin(interval '5 minutes', now(), timestamptz '2000-01-01 00:00:00+00');
  allowed boolean;
begin
  delete from public.signup_rate_limits where window_started_at < signup_window - interval '1 day';
  insert into public.signup_rate_limits(window_started_at,attempts) values (signup_window,1)
  on conflict (window_started_at) do update set attempts=signup_rate_limits.attempts+1
  where signup_rate_limits.attempts < 300 returning true into allowed;
  return coalesce(allowed,false);
end;
$$;
revoke all on function public.reserve_hongik_signup() from public,anon,authenticated;
grant execute on function public.reserve_hongik_signup() to service_role;
