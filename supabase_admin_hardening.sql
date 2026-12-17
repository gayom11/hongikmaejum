-- The administrator allowlist already has an own-row SELECT policy.
alter function public.is_hongik_admin() security invoker;
alter function public.is_hongik_admin() set search_path = '';
revoke execute on function public.is_hongik_admin() from public, anon;
grant execute on function public.is_hongik_admin() to authenticated, service_role;
