-- ════════════════════════════════════════════════════════════════════════════
-- Folio · Phase 4 — the hiring pipeline: applications, saved roles, shortlists
--
-- Builds on Phases 1–3 with the same conventions: n8n calls api.dispatch only;
-- every api.* function returns { status, body }.
--
-- Designers apply (with an optional note), withdraw, and save roles.
-- Recruiters see each role's applicants and move them through
--   applied → viewed → interview → offer → hired   (or rejected)
-- Every status change is recorded in application_events, shown to the designer
-- as a timeline. Shortlists are the recruiter's private notes (decision D5):
-- designers never see them.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Tables ─────────────────────────────────────────────────────────────────

create table public.applications (
  id          uuid primary key default gen_random_uuid(),
  role_id     uuid not null references public.roles (id) on delete cascade,
  designer_id uuid not null references public.designer_profiles (user_id) on delete cascade,
  status      text not null default 'applied'
              check (status in ('applied', 'viewed', 'interview', 'offer', 'hired', 'rejected', 'withdrawn')),
  cover_note  text check (char_length(cover_note) <= 500),
  applied_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (role_id, designer_id)
);
create index applications_designer_idx on public.applications (designer_id, applied_at desc);

create table public.application_events (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  from_status    text,
  to_status      text not null,
  actor_id       uuid references public.profiles (id) on delete set null,
  at             timestamptz not null default clock_timestamp()
);
create index application_events_application_idx on public.application_events (application_id, at);
create index application_events_actor_idx on public.application_events (actor_id);

create table public.saved_roles (
  designer_id uuid not null references public.designer_profiles (user_id) on delete cascade,
  role_id     uuid not null references public.roles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (designer_id, role_id)
);
create index saved_roles_role_idx on public.saved_roles (role_id);

create table public.shortlists (
  role_id     uuid not null references public.roles (id) on delete cascade,
  designer_id uuid not null references public.designer_profiles (user_id) on delete cascade,
  added_by    uuid references public.profiles (id) on delete set null,
  source      text not null default 'manual' check (source in ('manual', 'suggested')),
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  primary key (role_id, designer_id)
);
create index shortlists_designer_idx on public.shortlists (designer_id);
create index shortlists_added_by_idx on public.shortlists (added_by);

create trigger applications_updated_at before update on public.applications
  for each row execute function public.set_updated_at();

alter table public.applications       enable row level security;
alter table public.application_events enable row level security;
alter table public.saved_roles        enable row level security;
alter table public.shortlists         enable row level security;

-- A designer sees their own applications; a company sees applications to its roles.
create policy "applications: own or to your company's roles" on public.applications
  for select using (
    designer_id = (select auth.uid())
    or exists (select 1 from public.roles r
                 join public.company_members m on m.company_id = r.company_id
                where r.id = role_id and m.user_id = (select auth.uid()))
  );
create policy "application events follow their application" on public.application_events
  for select using (exists (
    select 1 from public.applications a
     where a.id = application_id
       and (a.designer_id = (select auth.uid())
            or exists (select 1 from public.roles r
                         join public.company_members m on m.company_id = r.company_id
                        where r.id = a.role_id and m.user_id = (select auth.uid())))
  ));
create policy "saved roles are private" on public.saved_roles
  for select using (designer_id = (select auth.uid()));
-- Shortlists: only the company's members — never the designer (D5).
create policy "shortlists are private to the company" on public.shortlists
  for select using (exists (
    select 1 from public.roles r
      join public.company_members m on m.company_id = r.company_id
     where r.id = role_id and m.user_id = (select auth.uid())
  ));

-- ── Helpers ────────────────────────────────────────────────────────────────

-- The v1 score for any pair, computed on the spot (match_scores only holds
-- live roles; shortlists and applicants can outlive a role being live).
create or replace function matching.score_of(p_role uuid, p_designer uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select least(99, coalesce((
    select sum(b.pct)
      from public.designer_field_breakdown b
      join public.role_fields rf on rf.field_code = b.field_code and rf.role_id = p_role
     where b.designer_id = p_designer
  ), 0))::int
$$;

-- Any role by input.roleId (uuid-safe).
create or replace function api._role_by_id(p_input jsonb)
returns public.roles
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.roles;
begin
  begin
    select * into v_role from public.roles where id = (p_input ->> 'roleId')::uuid;
  exception when invalid_text_representation then
    return null;
  end;
  return v_role;
end $$;

create or replace function api._application(a public.applications)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'status', a.status,
    'coverNote', a.cover_note,
    'appliedAt', a.applied_at,
    'updatedAt', a.updated_at,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('from', e.from_status, 'to', e.to_status, 'at', e.at) order by e.at, e.id)
        from public.application_events e
       where e.application_id = a.id
    ), '[]'::jsonb)
  )
$$;

-- A role as the signed-in designer sees it (replaces the Phase 3 inline version).
create or replace function api._job(r public.roles, p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._role(r) || jsonb_build_object(
    'applied', coalesce(a.status <> 'withdrawn', false),
    'saved', exists (select 1 from public.saved_roles s where s.role_id = r.id and s.designer_id = p_user_id),
    'application', case when a.id is null then null else api._application(a) end,
    'match', case when m.role_id is null then null else jsonb_build_object(
      'score', m.score,
      'tier', m.tier,
      'explanation', matching.explain(r.id, p_user_id, 'designer')
    ) end
  )
    from (select 1) one
    left join public.applications a on a.role_id = r.id and a.designer_id = p_user_id
    left join public.match_scores m on m.role_id = r.id and m.designer_id = p_user_id
$$;

-- Phase 3 shapes, now with real pipeline counts.
create or replace function api._my_role(r public.roles)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._role(r) || jsonb_build_object(
    'screened', (select count(*) from public.match_scores m where m.role_id = r.id and m.score >= 70),
    'shortlisted', (select count(*) from public.shortlists s where s.role_id = r.id),
    'applicants', (select count(*) from public.applications a where a.role_id = r.id and a.status <> 'withdrawn')
  )
$$;

create or replace function api._candidate(p_role uuid, p_designer uuid, p_score int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'designer', api._designer_full(p_designer),
    'score', p_score,
    'tier', matching.tier(p_score),
    'explanation', matching.explain(p_role, p_designer, 'recruiter'),
    'shortlisted', exists (select 1 from public.shortlists s where s.role_id = p_role and s.designer_id = p_designer),
    'applied', exists (select 1 from public.applications a
                        where a.role_id = p_role and a.designer_id = p_designer and a.status <> 'withdrawn')
  )
$$;

-- An application as the recruiter sees it: the candidate plus the application.
create or replace function api._applicant(a public.applications)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._application(a)
      || api._candidate(a.role_id, a.designer_id, matching.score_of(a.role_id, a.designer_id))
      || jsonb_build_object('roleId', a.role_id)
$$;

create or replace function api._record_event(p_application uuid, p_from text, p_to text, p_actor uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.application_events (application_id, from_status, to_status, actor_id)
  values (p_application, p_from, p_to, p_actor)
$$;

-- ── API: Find Jobs (replaces Phase 3: real applied / saved) ────────────────

create or replace function api.jobs(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_filter text := coalesce(api._text(p_input, 'filter'), 'all');
  v_sort   text := coalesce(api._text(p_input, 'sort'), 'match');
  v_limit  int := 60;
begin
  if v_filter not in ('all', 'full_time', 'freelance', 'remote') then
    return api._err(400, 'invalid_filter', 'filter must be all, full_time, freelance or remote.');
  end if;
  if v_sort not in ('match', 'recent') then
    return api._err(400, 'invalid_sort', 'sort must be match or recent.');
  end if;
  if api._text(p_input, 'limit') is not null then
    if api._text(p_input, 'limit') !~ '^\d{1,3}$' then
      return api._err(400, 'invalid_limit', 'limit must be a number from 1 to 60.');
    end if;
    v_limit := least(greatest(api._text(p_input, 'limit')::int, 1), 60);
  end if;

  return api._ok(coalesce((
    select jsonb_agg(api._job(x.r, p_user_id) order by x.rn)
      from (
        select r,
               row_number() over (
                 order by case when v_sort = 'match' then m.score end desc nulls last,
                          r.published_at desc, r.id
               ) as rn
          from public.roles r
          left join public.match_scores m on m.role_id = r.id and m.designer_id = p_user_id
         where r.status = 'live'
           and (v_filter = 'all'
                or (v_filter = 'full_time' and r.employment_type = 'full_time')
                or (v_filter = 'freelance' and r.employment_type = 'freelance')
                or (v_filter = 'remote' and r.remote))
      ) x
     where x.rn <= v_limit
  ), '[]'::jsonb));
end $$;

-- ── API: designer side ─────────────────────────────────────────────────────

-- { applied: [job with its application], saved: [job] } — newest first.
-- Roles that have since closed stay in the list (live: false).
create or replace function api.my_applications(p_user_id uuid, p_input jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._ok(jsonb_build_object(
    'applied', coalesce((
      select jsonb_agg(api._job(r, p_user_id) order by a.applied_at desc, a.id)
        from public.applications a
        join public.roles r on r.id = a.role_id
       where a.designer_id = p_user_id
    ), '[]'::jsonb),
    'saved', coalesce((
      select jsonb_agg(api._job(r, p_user_id) order by s.created_at desc, s.role_id)
        from public.saved_roles s
        join public.roles r on r.id = s.role_id
       where s.designer_id = p_user_id
    ), '[]'::jsonb)
  ))
$$;

-- Input: { roleId, note? (≤ 500) }. 201 with the job; applying again after
-- withdrawing reopens the same application (200).
create or replace function api.apply_to_role(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._role_by_id(p_input);
  v_note text := api._text(p_input, 'note');
  v_app  public.applications;
begin
  if not exists (select 1 from public.designer_profiles where user_id = p_user_id) then
    return api._err(403, 'no_designer_profile', 'Create a designer profile first.');
  end if;
  if v_role.id is null or v_role.status <> 'live' then
    return api._err(404, 'not_found', 'This role is no longer open.');
  end if;
  if char_length(v_note) > 500 then
    return api._err(400, 'too_long', 'Your note is limited to 500 characters.');
  end if;

  select * into v_app from public.applications where role_id = v_role.id and designer_id = p_user_id;

  if v_app.id is null then
    insert into public.applications (role_id, designer_id, cover_note)
    values (v_role.id, p_user_id, v_note)
    returning * into v_app;
    perform api._record_event(v_app.id, null, 'applied', p_user_id);
    return api._ok(api._job(v_role, p_user_id), 201);
  end if;

  if v_app.status <> 'withdrawn' then
    return api._err(409, 'already_applied', 'You have already applied to this role.');
  end if;

  update public.applications
     set status = 'applied', cover_note = v_note, applied_at = now()
   where id = v_app.id;
  perform api._record_event(v_app.id, 'withdrawn', 'applied', p_user_id);
  return api._ok(api._job(v_role, p_user_id));
end $$;

-- Input: { roleId }. Not possible once hired or rejected.
create or replace function api.withdraw_application(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._role_by_id(p_input);
  v_app  public.applications;
begin
  select * into v_app from public.applications where role_id = v_role.id and designer_id = p_user_id;
  if v_app.id is null then
    return api._err(404, 'not_found', 'Application not found.');
  end if;
  if v_app.status in ('hired', 'rejected') then
    return api._err(409, 'cannot_withdraw', 'This application has already been decided.');
  end if;
  if v_app.status <> 'withdrawn' then
    update public.applications set status = 'withdrawn' where id = v_app.id;
    perform api._record_event(v_app.id, v_app.status, 'withdrawn', p_user_id);
  end if;
  return api._ok(api._job(v_role, p_user_id));
end $$;

-- Input: { roleId }. Saving needs a designer profile and a live role;
-- unsaving always works (and is a no-op when not saved).
create or replace function api.save_role(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._role_by_id(p_input);
begin
  if not exists (select 1 from public.designer_profiles where user_id = p_user_id) then
    return api._err(403, 'no_designer_profile', 'Create a designer profile first.');
  end if;
  if v_role.id is null or v_role.status <> 'live' then
    return api._err(404, 'not_found', 'This role is no longer open.');
  end if;
  insert into public.saved_roles (designer_id, role_id) values (p_user_id, v_role.id)
  on conflict do nothing;
  return api._ok(api._job(v_role, p_user_id));
end $$;

create or replace function api.unsave_role(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._role_by_id(p_input);
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;
  delete from public.saved_roles where designer_id = p_user_id and role_id = v_role.id;
  return api._ok(api._job(v_role, p_user_id));
end $$;

-- ── API: recruiter side ────────────────────────────────────────────────────

-- Input: { roleId }. Everyone who applied (withdrawn last), best match first.
create or replace function api.applicants(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._own_role(p_user_id, p_input);
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;
  return api._ok(coalesce((
    select jsonb_agg(api._applicant(a)
                     order by (a.status = 'withdrawn'), matching.score_of(a.role_id, a.designer_id) desc,
                              a.applied_at desc, a.id)
      from public.applications a
     where a.role_id = v_role.id
  ), '[]'::jsonb));
end $$;

-- Input: { applicationId, status: viewed | interview | offer | hired | rejected }.
create or replace function api.set_application_status(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text := api._text(p_input, 'status');
  v_app    public.applications;
begin
  begin
    select a.* into v_app
      from public.applications a
      join public.roles r on r.id = a.role_id
     where a.id = (p_input ->> 'applicationId')::uuid
       and api._is_member(p_user_id, r.company_id);
  exception when invalid_text_representation then
    v_app := null;
  end;
  if v_app.id is null then
    return api._err(404, 'not_found', 'Application not found.');
  end if;
  if coalesce(v_status, '') not in ('viewed', 'interview', 'offer', 'hired', 'rejected') then
    return api._err(400, 'invalid_status', 'Status must be viewed, interview, offer, hired or rejected.');
  end if;
  if v_app.status = 'withdrawn' then
    return api._err(409, 'withdrawn', 'The designer withdrew this application.');
  end if;

  if v_app.status <> v_status then
    perform api._record_event(v_app.id, v_app.status, v_status, p_user_id);
    update public.applications set status = v_status where id = v_app.id
    returning * into v_app;
  end if;
  return api._ok(api._applicant(v_app));
end $$;

-- Input: { roleId? }. Shortlisted candidates across your roles (or one role),
-- newest first.
create or replace function api.shortlists(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.roles;
begin
  if api._text(p_input, 'roleId') is not null then
    v_role := api._own_role(p_user_id, p_input);
    if v_role.id is null then
      return api._err(404, 'not_found', 'Role not found.');
    end if;
  end if;

  return api._ok(coalesce((
    select jsonb_agg(jsonb_build_object(
             'designer', api._designer_full(s.designer_id),
             'role', api._role(r),
             'score', matching.score_of(r.id, s.designer_id),
             'explanation', matching.explain(r.id, s.designer_id, 'recruiter'),
             'suggested', s.source = 'suggested',
             'note', s.note,
             'addedAt', s.created_at
           ) order by s.created_at desc, s.designer_id)
      from public.shortlists s
      join public.roles r on r.id = s.role_id
     where api._is_member(p_user_id, r.company_id)
       and (v_role.id is null or r.id = v_role.id)
  ), '[]'::jsonb));
end $$;

-- Input: { roleId, designerId, note? }. Idempotent.
create or replace function api.add_shortlist(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role     public.roles := api._own_role(p_user_id, p_input);
  v_note     text := api._text(p_input, 'note');
  v_designer uuid;
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;
  begin
    select user_id into v_designer from public.designer_profiles
     where user_id = (p_input ->> 'designerId')::uuid;
  exception when invalid_text_representation then
    v_designer := null;
  end;
  if v_designer is null then
    return api._err(404, 'designer_not_found', 'Designer not found.');
  end if;
  if char_length(v_note) > 500 then
    return api._err(400, 'too_long', 'Notes are limited to 500 characters.');
  end if;

  insert into public.shortlists (role_id, designer_id, added_by, note)
  values (v_role.id, v_designer, p_user_id, v_note)
  on conflict (role_id, designer_id) do update set note = coalesce(excluded.note, public.shortlists.note);

  return api._ok(jsonb_build_object('roleId', v_role.id, 'designerId', v_designer, 'shortlisted', true));
end $$;

-- Input: { roleId, designerId }. Idempotent.
create or replace function api.remove_shortlist(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._own_role(p_user_id, p_input);
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;
  begin
    delete from public.shortlists
     where role_id = v_role.id and designer_id = (p_input ->> 'designerId')::uuid;
  exception when invalid_text_representation then
    return api._err(404, 'designer_not_found', 'Designer not found.');
  end;
  return api._ok(jsonb_build_object('roleId', v_role.id, 'designerId', p_input ->> 'designerId', 'shortlisted', false));
end $$;

-- Dashboard (replaces Phase 3): real shortlist count, plus applicants.
create or replace function api.dashboard(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._own_role(p_user_id, p_input);
  v_screened    int;
  v_cleared     int;
  v_strong      int;
  v_shortlisted int;
  v_applicants  int;
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;

  select count(*),
         count(*) filter (where score >= 70),
         count(*) filter (where score >= 85)
    into v_screened, v_cleared, v_strong
    from public.match_scores where role_id = v_role.id;
  select count(*) into v_shortlisted from public.shortlists where role_id = v_role.id;
  select count(*) into v_applicants from public.applications
   where role_id = v_role.id and status <> 'withdrawn';

  return api._ok(jsonb_build_object(
    'role', api._role(v_role),
    'stats', jsonb_build_object(
      'openRoles', (select count(*) from public.roles r
                     where r.status = 'live' and api._is_member(p_user_id, r.company_id)),
      'strongMatches', v_strong,
      'shortlisted', v_shortlisted,
      'autoScreened', v_screened,
      'applicants', v_applicants
    ),
    'funnel', jsonb_build_object('sourced', v_screened, 'cleared', v_cleared, 'shortlisted', v_shortlisted),
    'candidates', coalesce((
      select jsonb_agg(api._candidate(m.role_id, m.designer_id, m.score) order by m.score desc, m.designer_id)
        from (select * from public.match_scores
               where role_id = v_role.id
               order by score desc, designer_id
               limit 12) m
    ), '[]'::jsonb)
  ));
end $$;

-- ── Dispatcher (replaces the Phase 3 version) ──────────────────────────────

create or replace function api.dispatch(p_endpoint text, p_user_id uuid, p_input jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_input jsonb := coalesce(p_input, '{}'::jsonb);
begin
  if jsonb_typeof(v_input) <> 'object' then
    return api._err(400, 'invalid_body', 'Request body must be a JSON object.');
  end if;

  -- Public endpoints: work signed in or out.
  if p_endpoint = 'feed' then
    return api.feed(p_user_id, v_input);
  end if;

  if p_user_id is null then
    return api._err(401, 'unauthorized', 'Sign in to continue.');
  end if;

  return case p_endpoint
    -- Phase 1 · accounts
    when 'get_me'                  then api.get_me(p_user_id)
    when 'update_me'               then api.update_me(p_user_id, v_input)
    when 'get_caller_context'      then api.get_caller_context(p_user_id)
    when 'create_designer_profile' then api.create_designer_profile(p_user_id, v_input)
    when 'create_company'          then api.create_company(p_user_id, v_input)
    -- Phase 2 · portfolio
    when 'my_projects'             then api.my_projects(p_user_id, v_input)
    when 'create_project'          then api.create_project(p_user_id, v_input)
    when 'add_project_media'       then api.add_project_media(p_user_id, v_input)
    when 'publish_project'         then api.publish_project(p_user_id, v_input)
    when 'delete_project'          then api.delete_project(p_user_id, v_input)
    -- Phase 3 · roles and matching
    when 'jobs'                    then api.jobs(p_user_id, v_input)
    when 'my_roles'                then api.my_roles(p_user_id, v_input)
    when 'create_role'             then api.create_role(p_user_id, v_input)
    when 'close_role'              then api.close_role(p_user_id, v_input)
    when 'dashboard'               then api.dashboard(p_user_id, v_input)
    when 'talent'                  then api.talent(p_user_id, v_input)
    -- Phase 4 · pipeline
    when 'my_applications'         then api.my_applications(p_user_id, v_input)
    when 'apply_to_role'           then api.apply_to_role(p_user_id, v_input)
    when 'withdraw_application'    then api.withdraw_application(p_user_id, v_input)
    when 'save_role'               then api.save_role(p_user_id, v_input)
    when 'unsave_role'             then api.unsave_role(p_user_id, v_input)
    when 'applicants'              then api.applicants(p_user_id, v_input)
    when 'set_application_status'  then api.set_application_status(p_user_id, v_input)
    when 'shortlists'              then api.shortlists(p_user_id, v_input)
    when 'add_shortlist'           then api.add_shortlist(p_user_id, v_input)
    when 'remove_shortlist'        then api.remove_shortlist(p_user_id, v_input)
    else api._err(404, 'unknown_endpoint', 'Unknown endpoint.')
  end;
end $$;

-- ── Access ─────────────────────────────────────────────────────────────────

revoke all on all functions in schema api from public;
revoke all on all functions in schema matching from public;
grant execute on function api.dispatch(text, uuid, jsonb) to n8n_api;
