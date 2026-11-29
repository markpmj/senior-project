-- ════════════════════════════════════════════════════════════════════════════
-- Folio · Phase 3 — roles and matching
--
-- Builds on the Phase 1 (accounts) and Phase 2 (portfolio) migrations, with the
-- same conventions: n8n calls api.dispatch only; every api.* function returns
-- { status, body }.
--
-- Matching v1 (docs/ARCHITECTURE.md §7.2):
--   score(designer, role) = min(99, Σ breakdown pct of the role's fields)
-- Scores are stored in match_scores and recomputed when their inputs change:
--   - a designer's breakdown changes (project published / deleted) → that designer
--   - a role is created or closed                                  → that role
-- ════════════════════════════════════════════════════════════════════════════

-- ── Tables ─────────────────────────────────────────────────────────────────

create table public.roles (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  created_by      uuid references public.profiles (id) on delete set null,
  title           text not null check (char_length(title) between 1 and 120),
  employment_type text not null check (employment_type in ('full_time', 'contract', 'freelance')),
  location        text not null check (char_length(location) between 1 and 80),
  remote          boolean not null default false,
  salary_min      int check (salary_min between 0 and 10000000),
  salary_max      int check (salary_max between 0 and 10000000),
  salary_unit     text not null default 'month' check (salary_unit in ('month', 'day', 'project')),
  brief           text check (char_length(brief) <= 2000),
  status          text not null default 'live' check (status in ('draft', 'live', 'closed')),
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (salary_min is null or salary_max is null or salary_max >= salary_min),
  check (status = 'draft' or published_at is not null)
);
create index roles_company_idx on public.roles (company_id);
create index roles_created_by_idx on public.roles (created_by);
-- Find Jobs: live roles, newest first.
create index roles_live_idx on public.roles (published_at desc, id) where status = 'live';

create table public.role_fields (
  role_id    uuid not null references public.roles (id) on delete cascade,
  field_code text not null references public.fields (code),
  primary key (role_id, field_code)
);
create index role_fields_field_idx on public.role_fields (field_code);

-- Derived: one row per (live role, designer with published work).
create table public.match_scores (
  role_id           uuid not null references public.roles (id) on delete cascade,
  designer_id       uuid not null references public.designer_profiles (user_id) on delete cascade,
  score             int not null check (score between 0 and 99),
  tier              text not null check (tier in ('strong', 'good', 'possible', 'stretch')),
  algorithm_version int not null default 1,
  computed_at       timestamptz not null default now(),
  primary key (role_id, designer_id)
);
create index match_scores_designer_idx on public.match_scores (designer_id);
create index match_scores_role_score_idx on public.match_scores (role_id, score desc);

create trigger roles_updated_at before update on public.roles
  for each row execute function public.set_updated_at();

alter table public.roles        enable row level security;
alter table public.role_fields  enable row level security;
alter table public.match_scores enable row level security;

-- Live roles are public; a company's members also see its draft/closed roles.
-- match_scores has no policies: only the api.* functions read it.
create policy "live roles are public" on public.roles
  for select using (
    status = 'live'
    or exists (select 1 from public.company_members m
                where m.company_id = roles.company_id and m.user_id = (select auth.uid()))
  );
create policy "fields of visible roles are public" on public.role_fields
  for select using (exists (
    select 1 from public.roles r
     where r.id = role_id
       and (r.status = 'live'
            or exists (select 1 from public.company_members m
                        where m.company_id = r.company_id and m.user_id = (select auth.uid())))
  ));

-- ── Matching ───────────────────────────────────────────────────────────────

create or replace function matching.tier(p_score int)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_score >= 85 then 'strong'
    when p_score >= 70 then 'good'
    when p_score >= 40 then 'possible'
    else 'stretch'
  end
$$;

-- Every designer with published work, scored against one role. A role that
-- isn't live has no scores.
create or replace function matching.recompute_for_role(p_role uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.match_scores where role_id = p_role;

  if not exists (select 1 from public.roles where id = p_role and status = 'live') then
    return;
  end if;

  insert into public.match_scores (role_id, designer_id, score, tier)
  with scored as (
    select d.designer_id,
           least(99, coalesce((
             select sum(b.pct)
               from public.designer_field_breakdown b
               join public.role_fields rf on rf.field_code = b.field_code and rf.role_id = p_role
              where b.designer_id = d.designer_id
           ), 0))::int as score
      from (select distinct designer_id from public.designer_field_breakdown) d
  )
  select p_role, designer_id, score, matching.tier(score) from scored;
end $$;

-- One designer scored against every live role (no work published → no scores).
create or replace function matching.recompute_for_designer(p_designer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.match_scores where designer_id = p_designer;

  if not exists (select 1 from public.designer_field_breakdown where designer_id = p_designer) then
    return;
  end if;

  insert into public.match_scores (role_id, designer_id, score, tier)
  with scored as (
    select r.id as role_id,
           least(99, coalesce((
             select sum(b.pct)
               from public.designer_field_breakdown b
               join public.role_fields rf on rf.field_code = b.field_code and rf.role_id = r.id
              where b.designer_id = p_designer
           ), 0))::int as score
      from public.roles r
     where r.status = 'live'
  )
  select role_id, p_designer, score, matching.tier(score) from scored;
end $$;

-- Same as Phase 2, plus: a new breakdown means new match scores.
-- (Called by api.publish_project and api.delete_project.)
create or replace function matching.recompute_breakdown(p_designer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.designer_field_breakdown where designer_id = p_designer;

  insert into public.designer_field_breakdown (designer_id, field_code, pct)
  with counts as (
    select pf.field_code, count(*)::numeric as n
      from public.project_fields pf
      join public.projects p on p.id = pf.project_id
     where p.designer_id = p_designer
       and p.status = 'published'
       and pf.confirmed
     group by pf.field_code
  ),
  shares as (
    select field_code,
           n * 100 / sum(n) over () as exact,
           floor(n * 100 / sum(n) over ()) as base
      from counts
  ),
  ranked as (
    select field_code, exact, base,
           row_number() over (order by exact - base desc, exact desc, field_code) as rn,
           100 - sum(base) over () as leftover
      from shares
  )
  select p_designer, field_code, (base + case when rn <= leftover then 1 else 0 end)::int
    from ranked;

  perform matching.recompute_for_designer(p_designer);
end $$;

-- The one-line "why" under a match, for the designer ("your") or the
-- recruiter ("their"). Mirrors coverageNote() in src/lib/match.js.
create or replace function matching.explain(p_role uuid, p_designer uuid, p_audience text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_whose   text := case when p_audience = 'designer' then 'your' else 'their' end;
  v_total   int;
  v_covered int;
  v_top     text[];
  v_first   text[];
begin
  select count(*) into v_total from public.role_fields where role_id = p_role;

  select count(*), (array_agg(f.label_en order by b.pct desc, f.sort_order))[1:2]
    into v_covered, v_top
    from public.role_fields rf
    join public.designer_field_breakdown b on b.field_code = rf.field_code and b.designer_id = p_designer
    join public.fields f on f.code = rf.field_code
   where rf.role_id = p_role and b.pct > 0;

  if v_covered = 0 then
    select (array_agg(f.label_en order by f.sort_order))[1:2] into v_first
      from public.role_fields rf
      join public.fields f on f.code = rf.field_code
     where rf.role_id = p_role;
    return 'A stretch — none of ' || v_whose || ' work is tagged '
        || array_to_string(v_first, ' or ') || ' yet.';
  end if;

  return initcap(v_whose) || ' ' || array_to_string(v_top, ' and ')
      || ' work fits this brief — ' || v_covered || ' of ' || v_total || ' brief fields covered.';
end $$;

-- ── JSON shapes ────────────────────────────────────────────────────────────

create or replace function api._employment_label(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_code
    when 'full_time' then 'Full-time'
    when 'contract' then 'Contract'
    when 'freelance' then 'Freelance'
  end
$$;

-- "฿45,000 – 65,000 / month", "฿2,500 / day", "Up to ฿35,000 / project".
create or replace function api._salary_text(p_min int, p_max int, p_unit text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_min is null and p_max is null then 'Salary not stated'
    when p_min is null then 'Up to ฿' || to_char(p_max, 'FM999,999,999') || ' / ' || p_unit
    when p_max is null or p_max = p_min then '฿' || to_char(p_min, 'FM999,999,999') || ' / ' || p_unit
    else '฿' || to_char(p_min, 'FM999,999,999') || ' – ' || to_char(p_max, 'FM999,999,999') || ' / ' || p_unit
  end
$$;

create or replace function api._role_fields(p_role uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(f.label_en order by f.sort_order), '[]'::jsonb)
    from public.role_fields rf
    join public.fields f on f.code = rf.field_code
   where rf.role_id = p_role
$$;

-- A role as everyone sees it (docs/phase-3-setup.md Part C).
create or replace function api._role(r public.roles)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'company', c.name,
    'companyId', c.id,
    'companyInitials', c.initials,
    'location', r.location,
    'employmentType', api._employment_label(r.employment_type),
    'remote', r.remote,
    'salary', api._salary_text(r.salary_min, r.salary_max, r.salary_unit),
    'salaryMin', r.salary_min,
    'salaryMax', r.salary_max,
    'salaryUnit', r.salary_unit,
    'fields', api._role_fields(r.id),
    'brief', coalesce(r.brief, ''),
    'live', r.status = 'live',
    'status', r.status,
    'publishedAt', r.published_at
  )
    from public.companies c
   where c.id = r.company_id
$$;

-- A role as its company sees it: with screening counts.
create or replace function api._my_role(r public.roles)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._role(r) || jsonb_build_object(
    'screened', (select count(*) from public.match_scores m where m.role_id = r.id and m.score >= 70),
    -- Shortlists arrive in Phase 4.
    'shortlisted', 0
  )
$$;

-- A designer with everything the candidate card and modal show.
create or replace function api._designer_full(p_designer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._designer_card(p_designer) || jsonb_build_object(
    'aiSummary', coalesce(d.ai_summary, ''),
    'bio', coalesce(d.bio, ''),
    'styleBreakdown', coalesce((
      select jsonb_agg(jsonb_build_object('field', f.label_en, 'pct', b.pct) order by b.pct desc, f.sort_order)
        from public.designer_field_breakdown b
        join public.fields f on f.code = b.field_code
       where b.designer_id = p_designer
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'title', p.title,
               'fields', api._project_fields(p.id),
               'coverPath', p.cover_path,
               'coverStyle', p.cover_style
             ) order by p.published_at desc, p.id)
        from (select * from public.projects q
               where q.designer_id = p_designer and q.status = 'published'
               order by q.published_at desc, q.id
               limit 6) p
    ), '[]'::jsonb)
  )
    from public.designer_profiles d
   where d.user_id = p_designer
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
    -- Shortlists arrive in Phase 4.
    'shortlisted', false
  )
$$;

-- ── Ownership ──────────────────────────────────────────────────────────────

create or replace function api._is_member(p_user_id uuid, p_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.company_members where company_id = p_company and user_id = p_user_id)
$$;

-- The role in input.roleId, if it belongs to one of the caller's companies.
create or replace function api._own_role(p_user_id uuid, p_input jsonb)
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
    select r.* into v_role
      from public.roles r
     where r.id = (p_input ->> 'roleId')::uuid
       and api._is_member(p_user_id, r.company_id);
  exception when invalid_text_representation then
    return null;
  end;
  return v_role;
end $$;

-- ── API: designer side ─────────────────────────────────────────────────────

-- Live roles for the signed-in user, with their match when they have
-- published work. Input (query string): filter = all | full_time | freelance |
-- remote; sort = match (default) | recent; limit 1–60 (default 60).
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
    select jsonb_agg(x.item order by x.rn)
      from (
        select api._role(r) || jsonb_build_object(
                 'applied', false,  -- Phase 4
                 'saved', false,    -- Phase 4
                 'match', case when m.role_id is null then null else jsonb_build_object(
                   'score', m.score,
                   'tier', m.tier,
                   'explanation', matching.explain(r.id, p_user_id, 'designer')
                 ) end
               ) as item,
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

-- ── API: recruiter side ────────────────────────────────────────────────────

-- Every role of every company the caller belongs to (live first).
create or replace function api.my_roles(p_user_id uuid, p_input jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._ok(coalesce((
    select jsonb_agg(api._my_role(r) order by (r.status = 'live') desc, r.published_at desc nulls last, r.created_at desc)
      from public.roles r
     where api._is_member(p_user_id, r.company_id)
  ), '[]'::jsonb))
$$;

-- Input: { companyId? (needed when you belong to several), title,
--          employmentType: full_time | contract | freelance, location,
--          remote?, salaryMin?, salaryMax?, salaryUnit?: month | day | project,
--          fields: [label or code, …] (1–5), brief? }.
-- The role goes live immediately and is scored against every designer.
create or replace function api.create_role(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_txt text := api._text(p_input, 'companyId');
  v_company     uuid;
  v_count       int;
  v_title       text := api._text(p_input, 'title');
  v_type        text := lower(replace(coalesce(api._text(p_input, 'employmentType'), ''), '-', '_'));
  v_location    text := api._text(p_input, 'location');
  v_remote      text := lower(coalesce(api._text(p_input, 'remote'), 'false'));
  v_min_txt     text := api._text(p_input, 'salaryMin');
  v_max_txt     text := api._text(p_input, 'salaryMax');
  v_unit        text := coalesce(api._text(p_input, 'salaryUnit'), 'month');
  v_brief       text := api._text(p_input, 'brief');
  v_fields      text[];
  v_unknown     text;
  v_role        public.roles;
begin
  -- Which company is hiring
  if v_company_txt is null then
    select count(*), (array_agg(company_id))[1] into v_count, v_company
      from public.company_members where user_id = p_user_id;
    if v_count = 0 then
      return api._err(403, 'no_company', 'Create or join a company first.');
    elsif v_count > 1 then
      return api._err(400, 'choose_company', 'Choose which company is hiring.');
    end if;
  else
    begin
      v_company := v_company_txt::uuid;
    exception when invalid_text_representation then
      return api._err(403, 'not_member', 'You are not a member of that company.');
    end;
    if not api._is_member(p_user_id, v_company) then
      return api._err(403, 'not_member', 'You are not a member of that company.');
    end if;
  end if;

  if v_title is null or char_length(v_title) > 120 then
    return api._err(400, 'invalid_title', 'Role title is required (max 120 characters).');
  end if;
  if v_type not in ('full_time', 'contract', 'freelance') then
    return api._err(400, 'invalid_type', 'Type must be full-time, contract or freelance.');
  end if;
  if v_location is null or char_length(v_location) > 80 then
    return api._err(400, 'invalid_location', 'Location is required (max 80 characters).');
  end if;
  if v_remote not in ('true', 'false') then
    return api._err(400, 'invalid_remote', 'remote must be true or false.');
  end if;
  -- Format first, then size (OR doesn't promise left-to-right evaluation).
  if (v_min_txt is not null and v_min_txt !~ '^\d{1,8}$')
     or (v_max_txt is not null and v_max_txt !~ '^\d{1,8}$') then
    return api._err(400, 'invalid_salary', 'Salary must be a whole number of baht.');
  end if;
  if v_min_txt::int > 10000000 or v_max_txt::int > 10000000 then
    return api._err(400, 'invalid_salary', 'Salary is limited to ฿10,000,000.');
  end if;
  if v_min_txt is not null and v_max_txt is not null and v_max_txt::int < v_min_txt::int then
    return api._err(400, 'invalid_salary', 'The salary maximum is below the minimum.');
  end if;
  if v_unit not in ('month', 'day', 'project') then
    return api._err(400, 'invalid_salary_unit', 'Salary unit must be month, day or project.');
  end if;
  if char_length(v_brief) > 2000 then
    return api._err(400, 'too_long', 'The brief is limited to 2000 characters.');
  end if;

  if coalesce(jsonb_typeof(p_input -> 'fields'), '') <> 'array' then
    return api._err(400, 'invalid_fields', 'Choose at least one creative field.');
  elsif jsonb_array_length(p_input -> 'fields') = 0 then
    return api._err(400, 'invalid_fields', 'Choose at least one creative field.');
  end if;
  select string_agg(x, ', ') into v_unknown
    from jsonb_array_elements_text(p_input -> 'fields') x
   where not exists (select 1 from public.fields f where f.code = x or f.label_en = x);
  if v_unknown is not null then
    return api._err(400, 'invalid_fields', 'Unknown creative field: ' || v_unknown);
  end if;
  v_fields := array(
    select distinct f.code
      from jsonb_array_elements_text(p_input -> 'fields') x
      join public.fields f on f.code = x or f.label_en = x
  );
  if cardinality(v_fields) > 5 then
    return api._err(400, 'invalid_fields', 'Choose at most five creative fields.');
  end if;

  insert into public.roles (company_id, created_by, title, employment_type, location, remote,
                            salary_min, salary_max, salary_unit, brief, status, published_at)
  values (v_company, p_user_id, v_title, v_type, v_location, v_remote = 'true',
          v_min_txt::int, v_max_txt::int, v_unit, v_brief, 'live', now())
  returning * into v_role;

  insert into public.role_fields (role_id, field_code)
  select v_role.id, unnest(v_fields);

  perform matching.recompute_for_role(v_role.id);
  return api._ok(api._my_role(v_role), 201);
end $$;

-- Input: { roleId }. Stops matching and hides the role from Find Jobs.
create or replace function api.close_role(p_user_id uuid, p_input jsonb)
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

  update public.roles set status = 'closed' where id = v_role.id
  returning * into v_role;

  perform matching.recompute_for_role(v_role.id);
  return api._ok(api._my_role(v_role));
end $$;

-- Input: { roleId }. Stats, funnel and the top 12 candidates for one role.
create or replace function api.dashboard(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.roles := api._own_role(p_user_id, p_input);
  v_screened int;
  v_cleared  int;
  v_strong   int;
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;

  select count(*),
         count(*) filter (where score >= 70),
         count(*) filter (where score >= 85)
    into v_screened, v_cleared, v_strong
    from public.match_scores where role_id = v_role.id;

  return api._ok(jsonb_build_object(
    'role', api._role(v_role),
    'stats', jsonb_build_object(
      'openRoles', (select count(*) from public.roles r
                     where r.status = 'live' and api._is_member(p_user_id, r.company_id)),
      'strongMatches', v_strong,
      'shortlisted', 0,  -- Phase 4
      'autoScreened', v_screened
    ),
    'funnel', jsonb_build_object('sourced', v_screened, 'cleared', v_cleared, 'shortlisted', 0),
    'candidates', coalesce((
      select jsonb_agg(api._candidate(m.role_id, m.designer_id, m.score) order by m.score desc, m.designer_id)
        from (select * from public.match_scores
               where role_id = v_role.id
               order by score desc, designer_id
               limit 12) m
    ), '[]'::jsonb)
  ));
end $$;

-- Input (query string): roleId, field? (label or code), openOnly? (true),
-- minScore? (0–99), q? (name, headline or field). Up to 60 candidates.
create or replace function api.talent(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role  public.roles := api._own_role(p_user_id, p_input);
  v_field text := api._text(p_input, 'field');
  v_code  text;
  v_open  boolean := lower(coalesce(api._text(p_input, 'openOnly'), 'false')) = 'true';
  v_min   int;
  v_q     text := lower(api._text(p_input, 'q'));
begin
  if v_role.id is null then
    return api._err(404, 'not_found', 'Role not found.');
  end if;
  if v_field is not null then
    select code into v_code from public.fields where code = v_field or label_en = v_field;
    if v_code is null then
      return api._err(400, 'invalid_field', 'Unknown creative field.');
    end if;
  end if;
  if api._text(p_input, 'minScore') is not null then
    if api._text(p_input, 'minScore') !~ '^\d{1,3}$' then
      return api._err(400, 'invalid_min_score', 'minScore must be a number from 0 to 99.');
    end if;
    v_min := api._text(p_input, 'minScore')::int;
  end if;
  if char_length(v_q) > 100 then
    return api._err(400, 'invalid_query', 'Search text is limited to 100 characters.');
  end if;

  return api._ok(coalesce((
    select jsonb_agg(api._candidate(x.role_id, x.designer_id, x.score) order by x.score desc, x.designer_id)
      from (
        select m.role_id, m.designer_id, m.score
          from public.match_scores m
          join public.designer_profiles d on d.user_id = m.designer_id
          join public.profiles p on p.id = m.designer_id
         where m.role_id = v_role.id
           and (v_code is null or exists (
                 select 1 from public.designer_field_breakdown b
                  where b.designer_id = m.designer_id and b.field_code = v_code))
           and (not v_open or d.open_to_work)
           and (v_min is null or m.score >= v_min)
           and (v_q is null or position(v_q in lower(concat_ws(' ',
                  p.display_name, p.display_name_en, d.headline,
                  (select string_agg(f.label_en, ' ')
                     from public.designer_field_breakdown b
                     join public.fields f on f.code = b.field_code
                    where b.designer_id = m.designer_id)))) > 0)
         order by m.score desc, m.designer_id
         limit 60
      ) x
  ), '[]'::jsonb));
end $$;

-- ── Dispatcher (replaces the Phase 2 version) ──────────────────────────────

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
    else api._err(404, 'unknown_endpoint', 'Unknown endpoint.')
  end;
end $$;

-- ── Scores for anything already published ──────────────────────────────────

do $$
declare
  v_designer uuid;
begin
  for v_designer in select distinct designer_id from public.designer_field_breakdown loop
    perform matching.recompute_for_designer(v_designer);
  end loop;
end $$;

-- ── Access ─────────────────────────────────────────────────────────────────

revoke all on all functions in schema api from public;
revoke all on all functions in schema matching from public;
grant execute on function api.dispatch(text, uuid, jsonb) to n8n_api;
