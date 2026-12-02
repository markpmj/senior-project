-- ════════════════════════════════════════════════════════════════════════════
-- KANSO · Phase 4.5 — the direct data path (docs/ARCHITECTURE.md §6.1)
--
-- The browser calls Supabase directly instead of an n8n webhook per request,
-- so browsing no longer uses n8n executions (the plan allows 2,500 a month).
--
--   supabase.rpc('kanso_api', { p_endpoint: 'jobs', p_input: { filter: 'remote' } })
--
-- kanso_api is the only function the browser may execute. It passes the
-- caller's id from the JWT that Supabase has already verified (auth.uid()) to
-- the same api.dispatch the n8n workflows call, so every rule and check from
-- Phases 1–4 applies unchanged. Nothing in p_input can choose another user.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.kanso_api(p_endpoint text, p_input jsonb default '{}'::jsonb)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select api.dispatch(p_endpoint, (select auth.uid()), coalesce(p_input, '{}'::jsonb))
$$;

comment on function public.kanso_api(text, jsonb) is
  'KANSO API entry point for the browser: api.dispatch with the caller from the JWT. '
  'Returns { status, body: { data } | { error: { code, message } } }.';

revoke all on function public.kanso_api(text, jsonb) from public;
grant execute on function public.kanso_api(text, jsonb) to anon, authenticated;

-- One door: the Phase 1 helpers in the public schema are not API endpoints.
-- (Supabase grants new public functions to anon/authenticated by default.)
-- Triggers keep working: EXECUTE is checked when a trigger is created, not when
-- it fires.
revoke execute on function public.make_initials(text) from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
