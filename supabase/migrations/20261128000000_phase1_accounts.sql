-- ════════════════════════════════════════════════════════════════════════════
-- Folio · Phase 1 — accounts, profiles, companies
--
-- Conventions (docs/ARCHITECTURE.md §6.4):
--   * n8n calls exactly one function in the `api` schema per request and passes
--     the verified caller id as the first argument (p_user_id).
--   * Every api.* function returns an HTTP-ready envelope:
--         { "status": 200, "body": { "data": … } }
--         { "status": 409, "body": { "error": { "code": "…", "message": "…" } } }
--     so the n8n workflow only has to copy `status` and `body` into its response.
--   * Functions are SECURITY DEFINER with an empty search_path; every name is
--     schema-qualified.
-- ════════════════════════════════════════════════════════════════════════════

create schema if not exists api;

-- ── Helpers ────────────────────────────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- "Natwadee Srisuk" → "NS", "ณัฐวดี ศรีสุข" → "ณศ", "demo" → "D"
create or replace function public.make_initials(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(
      upper(
        coalesce(left(split_part(btrim(p_name), ' ', 1), 1), '') ||
        coalesce(left(nullif(split_part(regexp_replace(btrim(p_name), '\s+', ' ', 'g'), ' ', 2), ''), 1), '')
      ),
      ''
    ),
    '?'
  )
$$;

create or replace function api._ok(p_data jsonb, p_status int default 200)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('status', p_status, 'body', jsonb_build_object('data', p_data))
$$;

create or replace function api._err(p_status int, p_code text, p_message text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'status', p_status,
    'body', jsonb_build_object('error', jsonb_build_object('code', p_code, 'message', p_message))
  )
$$;

-- Trimmed text from a jsonb field; empty strings become null.
create or replace function api._text(p_input jsonb, p_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(p_input ->> p_key), '')
$$;

-- ── Taxonomy ───────────────────────────────────────────────────────────────

create table public.fields (
  code       text primary key,
  label_en   text not null,
  label_th   text not null,
  sort_order int  not null unique
);

insert into public.fields (code, label_en, label_th, sort_order) values
  ('branding',      'Branding',      'การสร้างแบรนด์', 1),
  ('packaging',     'Packaging',     'บรรจุภัณฑ์',      2),
  ('ui-ux',         'UI/UX',         'UI/UX',          3),
  ('illustration',  'Illustration',  'ภาพประกอบ',      4),
  ('motion',        'Motion',        'โมชันกราฟิก',     5),
  ('editorial',     'Editorial',     'สิ่งพิมพ์',        6),
  ('social',        'Social',        'โซเชียลมีเดีย',    7),
  ('3d',            '3D',            'สามมิติ (3D)',     8),
  ('typography',    'Typography',    'ตัวอักษร',        9),
  ('art-direction', 'Art Direction', 'กำกับศิลป์',      10);

-- ── Identity ───────────────────────────────────────────────────────────────

create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  display_name    text not null default '' check (char_length(display_name) <= 80),
  display_name_en text check (char_length(display_name_en) <= 80),
  initials        text not null default '?' check (char_length(initials) between 1 and 4),
  avatar_path     text,
  location        text check (char_length(location) <= 80),
  languages       text[] not null default '{}',
  active_view     text not null default 'designer' check (active_view in ('designer', 'recruiter')),
  locale          text not null default 'en' check (locale in ('th', 'en')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.designer_profiles (
  user_id               uuid primary key references public.profiles (id) on delete cascade,
  headline              text not null check (char_length(headline) between 1 and 120),
  primary_field         text not null references public.fields (code),
  rate_per_day          int check (rate_per_day between 0 and 1000000),
  open_to_work          boolean not null default true,
  bio                   text check (char_length(bio) <= 2000),
  ai_summary            text,
  ai_summary_updated_at timestamptz,
  cover_path            text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  initials   text not null check (char_length(initials) between 1 and 4),
  logo_path  text,
  location   text check (char_length(location) <= 80),
  website    text check (website ~* '^https?://'),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_members (
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner', 'member')),
  created_at  timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index company_members_user_idx on public.company_members (user_id);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger designer_profiles_updated_at before update on public.designer_profiles
  for each row execute function public.set_updated_at();
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- Every new auth user gets an (empty) profile row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
begin
  insert into public.profiles (id, display_name, initials)
  values (new.id, left(v_name, 80), public.make_initials(v_name))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Row-Level Security ─────────────────────────────────────────────────────
-- n8n reaches the data only through api.* functions (SECURITY DEFINER), so
-- these policies are a safety net for any direct client access (Decision N2).

alter table public.fields            enable row level security;
alter table public.profiles          enable row level security;
alter table public.designer_profiles enable row level security;
alter table public.companies         enable row level security;
alter table public.company_members   enable row level security;

create policy "fields are public" on public.fields
  for select using (true);

create policy "profiles are public" on public.profiles
  for select using (true);
create policy "users update their own profile" on public.profiles
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "designer profiles are public" on public.designer_profiles
  for select using (true);
create policy "designers update their own profile" on public.designer_profiles
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "companies are public" on public.companies
  for select using (true);

create policy "members see their own memberships" on public.company_members
  for select using ((select auth.uid()) = user_id);

-- ── API: reads ─────────────────────────────────────────────────────────────

-- The signed-in user's account: profile, designer profile (or null), companies.
-- Creates the profile row if it is missing (users created before the trigger).
create or replace function api.get_me(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_name  text;
  v_me    jsonb;
begin
  select u.email,
         coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(u.email, ''), '@', 1))
    into v_email, v_name
    from auth.users u
   where u.id = p_user_id;

  if not found then
    return api._err(404, 'not_found', 'Account not found.');
  end if;

  insert into public.profiles (id, display_name, initials)
  values (p_user_id, left(v_name, 80), public.make_initials(v_name))
  on conflict (id) do nothing;

  select jsonb_build_object(
           'profile', jsonb_build_object(
             'id', p.id,
             'email', v_email,
             'displayName', p.display_name,
             'displayNameEn', p.display_name_en,
             'initials', p.initials,
             'location', p.location,
             'languages', to_jsonb(p.languages),
             'activeView', p.active_view,
             'locale', p.locale
           ),
           'designer', (
             select jsonb_build_object(
                      'headline', d.headline,
                      'primaryField', d.primary_field,
                      'ratePerDay', d.rate_per_day,
                      'openToWork', d.open_to_work,
                      'bio', d.bio,
                      'aiSummary', d.ai_summary
                    )
               from public.designer_profiles d
              where d.user_id = p.id
           ),
           'companies', coalesce((
             select jsonb_agg(
                      jsonb_build_object(
                        'id', c.id,
                        'name', c.name,
                        'initials', c.initials,
                        'location', c.location,
                        'website', c.website,
                        'memberRole', m.member_role
                      )
                      order by c.created_at
                    )
               from public.company_members m
               join public.companies c on c.id = m.company_id
              where m.user_id = p.id
           ), '[]'::jsonb)
         )
    into v_me
    from public.profiles p
   where p.id = p_user_id;

  return api._ok(v_me);
end $$;

-- Minimal context other workflows use for role checks.
create or replace function api.get_caller_context(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select api._ok(jsonb_build_object(
    'userId', p_user_id,
    'hasDesignerProfile', exists (select 1 from public.designer_profiles d where d.user_id = p_user_id),
    'companyIds', coalesce(
      (select jsonb_agg(m.company_id order by m.created_at) from public.company_members m where m.user_id = p_user_id),
      '[]'::jsonb
    )
  ))
$$;

-- ── API: onboarding ────────────────────────────────────────────────────────

-- Input: { displayName?, location?, headline, primaryField, ratePerDay? }
create or replace function api.create_designer_profile(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headline text := api._text(p_input, 'headline');
  v_field    text := api._text(p_input, 'primaryField');
  v_name     text := api._text(p_input, 'displayName');
  v_location text := api._text(p_input, 'location');
  v_rate_txt text := api._text(p_input, 'ratePerDay');
  v_rate     int;
  v_me       jsonb;
begin
  v_me := api.get_me(p_user_id); -- also guarantees the profile row exists
  if (v_me ->> 'status')::int <> 200 then
    return v_me;
  end if;

  if exists (select 1 from public.designer_profiles where user_id = p_user_id) then
    return api._err(409, 'already_exists', 'You already have a designer profile.');
  end if;
  if v_headline is null or char_length(v_headline) > 120 then
    return api._err(400, 'invalid_headline', 'Headline is required (max 120 characters).');
  end if;
  if v_field is null or not exists (select 1 from public.fields where code = v_field) then
    return api._err(400, 'invalid_field', 'Choose a primary creative field.');
  end if;
  if v_rate_txt is not null then
    if v_rate_txt !~ '^\d{1,7}$' then
      return api._err(400, 'invalid_rate', 'Day rate must be a whole number of baht.');
    end if;
    v_rate := v_rate_txt::int;
  end if;
  if char_length(v_name) > 80 or char_length(v_location) > 80 then
    return api._err(400, 'too_long', 'Name and location are limited to 80 characters.');
  end if;

  update public.profiles
     set display_name = coalesce(v_name, display_name),
         initials     = case when v_name is not null then public.make_initials(v_name) else initials end,
         location     = coalesce(v_location, location),
         active_view  = 'designer'
   where id = p_user_id;

  insert into public.designer_profiles (user_id, headline, primary_field, rate_per_day)
  values (p_user_id, v_headline, v_field, v_rate);

  return api.get_me(p_user_id);
end $$;

-- Input: { name, location?, website? }. The caller becomes the owner.
create or replace function api.create_company(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name     text := api._text(p_input, 'name');
  v_location text := api._text(p_input, 'location');
  v_website  text := api._text(p_input, 'website');
  v_company  uuid;
  v_me       jsonb;
begin
  v_me := api.get_me(p_user_id);
  if (v_me ->> 'status')::int <> 200 then
    return v_me;
  end if;

  if v_name is null or char_length(v_name) > 120 then
    return api._err(400, 'invalid_name', 'Company name is required (max 120 characters).');
  end if;
  if char_length(v_location) > 80 then
    return api._err(400, 'too_long', 'Location is limited to 80 characters.');
  end if;
  if v_website is not null and v_website !~* '^https?://' then
    return api._err(400, 'invalid_website', 'Website must start with http:// or https://.');
  end if;

  insert into public.companies (name, initials, location, website, created_by)
  values (v_name, public.make_initials(v_name), v_location, v_website, p_user_id)
  returning id into v_company;

  insert into public.company_members (company_id, user_id, member_role)
  values (v_company, p_user_id, 'owner');

  update public.profiles set active_view = 'recruiter' where id = p_user_id;

  return api.get_me(p_user_id);
end $$;

-- ── API: account updates ───────────────────────────────────────────────────

-- Input: any of { displayName, displayNameEn, location, languages[], activeView, locale }
create or replace function api.update_me(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_view   text := api._text(p_input, 'activeView');
  v_locale text := api._text(p_input, 'locale');
  v_name   text := api._text(p_input, 'displayName');
  v_me     jsonb;
begin
  v_me := api.get_me(p_user_id);
  if (v_me ->> 'status')::int <> 200 then
    return v_me;
  end if;

  if v_view is not null then
    if v_view not in ('designer', 'recruiter') then
      return api._err(400, 'invalid_view', 'activeView must be "designer" or "recruiter".');
    end if;
    if v_view = 'designer'
       and not exists (select 1 from public.designer_profiles where user_id = p_user_id) then
      return api._err(403, 'no_designer_profile', 'Create a designer profile first.');
    end if;
    if v_view = 'recruiter'
       and not exists (select 1 from public.company_members where user_id = p_user_id) then
      return api._err(403, 'no_company', 'Create or join a company first.');
    end if;
  end if;
  if v_locale is not null and v_locale not in ('th', 'en') then
    return api._err(400, 'invalid_locale', 'locale must be "th" or "en".');
  end if;
  if char_length(v_name) > 80
     or char_length(api._text(p_input, 'displayNameEn')) > 80
     or char_length(api._text(p_input, 'location')) > 80 then
    return api._err(400, 'too_long', 'Names and location are limited to 80 characters.');
  end if;
  if p_input ? 'languages' and jsonb_typeof(p_input -> 'languages') <> 'array' then
    return api._err(400, 'invalid_languages', 'languages must be a list.');
  end if;

  update public.profiles
     set display_name    = coalesce(v_name, display_name),
         initials        = case when v_name is not null then public.make_initials(v_name) else initials end,
         display_name_en = case when p_input ? 'displayNameEn' then api._text(p_input, 'displayNameEn') else display_name_en end,
         location        = case when p_input ? 'location' then api._text(p_input, 'location') else location end,
         languages       = case when p_input ? 'languages'
                                then array(select btrim(x) from jsonb_array_elements_text(p_input -> 'languages') x where btrim(x) <> '')
                                else languages end,
         active_view     = coalesce(v_view, active_view),
         locale          = coalesce(v_locale, locale)
   where id = p_user_id;

  return api.get_me(p_user_id);
end $$;

-- ── API: single entry point for n8n ────────────────────────────────────────
-- Every n8n endpoint runs the same query:
--   select api.dispatch($1, $2::uuid, $3::jsonb) as result
-- with a constant endpoint name set inside the workflow (never taken from the
-- request), the verified user id, and the request body. Only allowlisted
-- endpoints run; add new ones here as features land.

create or replace function api.dispatch(p_endpoint text, p_user_id uuid, p_input jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_input jsonb := coalesce(p_input, '{}'::jsonb);
begin
  if p_user_id is null then
    return api._err(401, 'unauthorized', 'Sign in to continue.');
  end if;
  if jsonb_typeof(v_input) <> 'object' then
    return api._err(400, 'invalid_body', 'Request body must be a JSON object.');
  end if;

  return case p_endpoint
    when 'get_me'                  then api.get_me(p_user_id)
    when 'update_me'               then api.update_me(p_user_id, v_input)
    when 'get_caller_context'      then api.get_caller_context(p_user_id)
    when 'create_designer_profile' then api.create_designer_profile(p_user_id, v_input)
    when 'create_company'          then api.create_company(p_user_id, v_input)
    else api._err(404, 'unknown_endpoint', 'Unknown endpoint.')
  end;
end $$;

-- ── Access for n8n ─────────────────────────────────────────────────────────
-- n8n connects as `n8n_api`, which may only execute api.dispatch.
-- The role is created without a password; enable login once, outside git:
--   alter role n8n_api with login password '<strong password>';

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'n8n_api') then
    create role n8n_api nologin;
  end if;
end $$;

revoke all on schema api from public;
revoke all on all functions in schema api from public;
grant usage on schema api to n8n_api;
grant execute on function api.dispatch(text, uuid, jsonb) to n8n_api;
