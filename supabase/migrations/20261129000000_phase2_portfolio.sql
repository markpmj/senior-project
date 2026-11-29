-- ════════════════════════════════════════════════════════════════════════════
-- Folio · Phase 2 — portfolios: projects, images, style breakdown, feed
--
-- Builds on 20261128000000_phase1_accounts.sql (same conventions: n8n calls
-- api.dispatch only; every api.* function returns { status, body }).
--
-- Images: the browser uploads straight to Storage bucket `project-media` into
-- its own folder `<user id>/<project id>/<file>` (enforced by the storage
-- policies below), then registers the path with api.add_project_media. n8n
-- never needs the Supabase secret key.
-- ════════════════════════════════════════════════════════════════════════════

create schema if not exists matching;

-- Demo accounts (supabase/seed/demo_accounts.sql) are flagged so they can be
-- removed in one statement.
alter table public.profiles add column if not exists is_demo boolean not null default false;

create index if not exists companies_created_by_idx on public.companies (created_by);

-- ── Tables ─────────────────────────────────────────────────────────────────

create table public.projects (
  id                  uuid primary key default gen_random_uuid(),
  designer_id         uuid not null references public.designer_profiles (user_id) on delete cascade,
  title               text not null check (char_length(title) between 1 and 120),
  description         text check (char_length(description) <= 4000),
  role_on_project     text check (char_length(role_on_project) <= 120),
  tools               text[] not null default '{}',
  link_url            text check (link_url ~* '^https?://' and char_length(link_url) <= 500),
  cover_path          text,
  -- CSS gradient used when there is no cover image (demo projects).
  cover_style         text check (char_length(cover_style) <= 300),
  status              text not null default 'draft' check (status in ('draft', 'published')),
  field_depth         int check (field_depth between 0 and 100),
  views_count         int not null default 0 check (views_count >= 0),
  appreciations_count int not null default 0 check (appreciations_count >= 0),
  published_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);
create index projects_designer_idx on public.projects (designer_id);
-- The Discover feed: newest published first, keyset-paginated.
create index projects_feed_idx on public.projects (published_at desc, id desc) where status = 'published';

create table public.project_media (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  storage_path text not null check (char_length(storage_path) <= 300),
  kind         text not null default 'image' check (kind = 'image'),
  width        int check (width > 0),
  height       int check (height > 0),
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  unique (project_id, storage_path)
);
create index project_media_project_idx on public.project_media (project_id);

create table public.project_fields (
  project_id uuid not null references public.projects (id) on delete cascade,
  field_code text not null references public.fields (code),
  source     text not null default 'designer' check (source in ('designer', 'ai')),
  confidence numeric(4, 3) check (confidence between 0 and 1),
  confirmed  boolean not null default true,
  primary key (project_id, field_code)
);
create index project_fields_field_idx on public.project_fields (field_code);

-- Derived: share of each field across a designer's published, confirmed tags.
create table public.designer_field_breakdown (
  designer_id uuid not null references public.designer_profiles (user_id) on delete cascade,
  field_code  text not null references public.fields (code),
  pct         int not null check (pct between 0 and 100),
  primary key (designer_id, field_code)
);
create index designer_field_breakdown_field_idx on public.designer_field_breakdown (field_code);

create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

alter table public.projects                 enable row level security;
alter table public.project_media            enable row level security;
alter table public.project_fields           enable row level security;
alter table public.designer_field_breakdown enable row level security;

create policy "published projects are public" on public.projects
  for select using (status = 'published' or (select auth.uid()) = designer_id);
create policy "media of visible projects is public" on public.project_media
  for select using (exists (
    select 1 from public.projects p
     where p.id = project_id and (p.status = 'published' or p.designer_id = (select auth.uid()))
  ));
create policy "fields of visible projects are public" on public.project_fields
  for select using (exists (
    select 1 from public.projects p
     where p.id = project_id and (p.status = 'published' or p.designer_id = (select auth.uid()))
  ));
create policy "style breakdowns are public" on public.designer_field_breakdown
  for select using (true);

-- ── Storage: project images ────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-media', 'project-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Signed-in users may only write inside their own folder: <user id>/...
create policy "project media: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "project media: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "project media: delete from own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Style breakdown ────────────────────────────────────────────────────────

-- Largest-remainder rounding so the percentages always add up to exactly 100.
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
end $$;

-- ── JSON shapes ────────────────────────────────────────────────────────────

-- Designer as shown on project cards (docs/phase-2-setup.md Part C).
create or replace function api._designer_card(p_designer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'name', p.display_name,
    'nameEn', coalesce(p.display_name_en, p.display_name),
    'initials', p.initials,
    'title', d.headline,
    'recruiterTitle', d.headline,
    'primaryField', f.label_en,
    'location', coalesce(p.location, ''),
    'rate', coalesce(d.rate_per_day, 0),
    'languages', array_to_string(p.languages, ' · '),
    'openToWork', d.open_to_work,
    'fields', coalesce((
      select jsonb_agg(bf.label_en order by b.pct desc, bf.sort_order)
        from public.designer_field_breakdown b
        join public.fields bf on bf.code = b.field_code
       where b.designer_id = p.id
    ), jsonb_build_array(f.label_en))
  )
    from public.profiles p
    join public.designer_profiles d on d.user_id = p.id
    join public.fields f on f.code = d.primary_field
   where p.id = p_designer
$$;

create or replace function api._project_fields(p_project uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(f.label_en order by f.sort_order), '[]'::jsonb)
    from public.project_fields pf
    join public.fields f on f.code = pf.field_code
   where pf.project_id = p_project and pf.confirmed
$$;

-- A published project in the feed.
create or replace function api._feed_item(p public.projects)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'title', p.title,
    'description', coalesce(p.description, ''),
    'role', coalesce(p.role_on_project, ''),
    'tools', to_jsonb(p.tools),
    'linkUrl', p.link_url,
    'fields', api._project_fields(p.id),
    'coverPath', p.cover_path,
    'coverStyle', p.cover_style,
    'appreciations', p.appreciations_count,
    'views', p.views_count,
    'fieldDepth', coalesce(p.field_depth, 0),
    'publishedAt', p.published_at,
    'designer', api._designer_card(p.designer_id)
  )
$$;

-- The owner's view of a project, including drafts and media.
create or replace function api._my_project(p public.projects)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'title', p.title,
    'description', coalesce(p.description, ''),
    'role', coalesce(p.role_on_project, ''),
    'tools', to_jsonb(p.tools),
    'linkUrl', p.link_url,
    'fields', api._project_fields(p.id),
    'status', p.status,
    'coverPath', p.cover_path,
    'coverStyle', p.cover_style,
    'media', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'path', m.storage_path, 'width', m.width, 'height', m.height
             ) order by m.sort_order, m.created_at)
        from public.project_media m
       where m.project_id = p.id
    ), '[]'::jsonb),
    'appreciations', p.appreciations_count,
    'views', p.views_count,
    'publishedAt', p.published_at,
    'createdAt', p.created_at
  )
$$;

-- Published, and tagged with the field when one is given.
create or replace function api._in_feed(p public.projects, p_field_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.status = 'published'
     and (p_field_code is null or exists (
           select 1 from public.project_fields pf
            where pf.project_id = p.id and pf.field_code = p_field_code and pf.confirmed))
$$;

-- ── API: reads ─────────────────────────────────────────────────────────────

-- Public feed. Input: { field?: label or code, limit?: 1–60 (default 30),
-- cursor?: { publishedAt, id } from a previous page's nextCursor }.
create or replace function api.feed(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_field   text := api._text(p_input, 'field');
  v_code    text;
  v_limit   int := 30;
  v_after   timestamptz;
  v_id      uuid;
  v_items   jsonb;
  v_last_at timestamptz;
  v_last_id uuid;
begin
  if api._text(p_input, 'limit') is not null then
    if api._text(p_input, 'limit') !~ '^\d{1,3}$' then
      return api._err(400, 'invalid_limit', 'limit must be a number from 1 to 60.');
    end if;
    v_limit := least(greatest(api._text(p_input, 'limit')::int, 1), 60);
  end if;

  if v_field is not null then
    select code into v_code from public.fields where code = v_field or label_en = v_field;
    if v_code is null then
      return api._err(400, 'invalid_field', 'Unknown creative field.');
    end if;
  end if;

  if p_input ? 'cursor' and jsonb_typeof(p_input -> 'cursor') = 'object' then
    begin
      v_after := (p_input -> 'cursor' ->> 'publishedAt')::timestamptz;
      v_id    := (p_input -> 'cursor' ->> 'id')::uuid;
    exception when others then
      return api._err(400, 'invalid_cursor', 'cursor is not valid.');
    end;
  end if;

  select coalesce(jsonb_agg(api._feed_item(p) order by p.published_at desc, p.id desc), '[]'::jsonb)
    into v_items
    from public.projects p
   where p.id in (
     select q.id
       from public.projects q
      where api._in_feed(q, v_code)
        and (v_after is null or (q.published_at, q.id) < (v_after, v_id))
      order by q.published_at desc, q.id desc
      limit v_limit
   );

  -- A full page: there is a next page if anything older matches.
  if jsonb_array_length(v_items) = v_limit then
    select p.published_at, p.id into v_last_at, v_last_id
      from public.projects p
     where p.id = (v_items -> (v_limit - 1) ->> 'id')::uuid;
    if exists (
      select 1 from public.projects q
       where api._in_feed(q, v_code)
         and (q.published_at, q.id) < (v_last_at, v_last_id)
    ) then
      return api._ok(jsonb_build_object(
        'items', v_items,
        'nextCursor', jsonb_build_object('publishedAt', v_last_at, 'id', v_last_id)
      ));
    end if;
  end if;

  return api._ok(jsonb_build_object('items', v_items, 'nextCursor', null));
end $$;

-- The signed-in designer's portfolio: all projects (drafts too), style
-- breakdown and totals.
create or replace function api.my_projects(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.designer_profiles where user_id = p_user_id) then
    return api._err(403, 'no_designer_profile', 'Create a designer profile first.');
  end if;

  return api._ok(jsonb_build_object(
    'projects', coalesce((
      select jsonb_agg(api._my_project(p) order by p.created_at desc)
        from public.projects p
       where p.designer_id = p_user_id
    ), '[]'::jsonb),
    'breakdown', coalesce((
      select jsonb_agg(jsonb_build_object('field', f.label_en, 'pct', b.pct) order by b.pct desc, f.sort_order)
        from public.designer_field_breakdown b
        join public.fields f on f.code = b.field_code
       where b.designer_id = p_user_id
    ), '[]'::jsonb),
    'totals', (
      select jsonb_build_object(
               'published', count(*) filter (where status = 'published'),
               'drafts', count(*) filter (where status = 'draft'),
               'views', coalesce(sum(views_count) filter (where status = 'published'), 0),
               'appreciations', coalesce(sum(appreciations_count) filter (where status = 'published'), 0)
             )
        from public.projects
       where designer_id = p_user_id
    )
  ));
end $$;

-- ── API: writes ────────────────────────────────────────────────────────────

-- Shared ownership check: the project exists and belongs to the caller.
create or replace function api._own_project(p_user_id uuid, p_input jsonb)
returns public.projects
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  begin
    select * into v_project
      from public.projects
     where id = (p_input ->> 'projectId')::uuid
       and designer_id = p_user_id;
  exception when invalid_text_representation then
    return null;
  end;
  return v_project;
end $$;

-- Input: { title, description?, role?, tools?: string[], linkUrl?,
--          fields: [label or code, …] (1–5) }. Creates a draft.
create or replace function api.create_project(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title   text := api._text(p_input, 'title');
  v_desc    text := api._text(p_input, 'description');
  v_role    text := api._text(p_input, 'role');
  v_link    text := api._text(p_input, 'linkUrl');
  v_tools   text[];
  v_fields  text[];
  v_unknown text;
  v_project public.projects;
begin
  if not exists (select 1 from public.designer_profiles where user_id = p_user_id) then
    return api._err(403, 'no_designer_profile', 'Create a designer profile first.');
  end if;
  if v_title is null or char_length(v_title) > 120 then
    return api._err(400, 'invalid_title', 'Title is required (max 120 characters).');
  end if;
  if char_length(v_desc) > 4000 then
    return api._err(400, 'too_long', 'The brief is limited to 4000 characters.');
  end if;
  if char_length(v_role) > 120 then
    return api._err(400, 'too_long', 'Your role is limited to 120 characters.');
  end if;
  if v_link is not null and (v_link !~* '^https?://' or char_length(v_link) > 500) then
    return api._err(400, 'invalid_link', 'Project link must start with http:// or https://.');
  end if;

  if p_input ? 'tools' then
    if jsonb_typeof(p_input -> 'tools') <> 'array' then
      return api._err(400, 'invalid_tools', 'tools must be a list.');
    end if;
    v_tools := array(
      select distinct btrim(t) from jsonb_array_elements_text(p_input -> 'tools') t
       where btrim(t) <> '' and char_length(btrim(t)) <= 40
    );
    if cardinality(v_tools) > 12 then
      return api._err(400, 'invalid_tools', 'List at most 12 tools.');
    end if;
  end if;

  if coalesce(jsonb_typeof(p_input -> 'fields'), '') <> 'array' then
    return api._err(400, 'invalid_fields', 'Tag at least one creative field.');
  elsif jsonb_array_length(p_input -> 'fields') = 0 then
    return api._err(400, 'invalid_fields', 'Tag at least one creative field.');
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
    return api._err(400, 'invalid_fields', 'Tag at most five creative fields.');
  end if;

  insert into public.projects (designer_id, title, description, role_on_project, tools, link_url)
  values (p_user_id, v_title, v_desc, v_role, coalesce(v_tools, '{}'), v_link)
  returning * into v_project;

  insert into public.project_fields (project_id, field_code)
  select v_project.id, unnest(v_fields);

  return api._ok(api._my_project(v_project), 201);
end $$;

-- Input: { projectId, path, width?, height?, isCover? }. The file must already
-- be uploaded to project-media/<user id>/<project id>/<name>.<jpg|jpeg|png|webp>.
create or replace function api.add_project_media(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects := api._own_project(p_user_id, p_input);
  v_path    text := api._text(p_input, 'path');
  v_width   int;
  v_height  int;
begin
  if v_project.id is null then
    return api._err(404, 'not_found', 'Project not found.');
  end if;
  if v_path is null
     or v_path !~* ('^' || p_user_id::text || '/' || v_project.id::text || '/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$') then
    return api._err(400, 'invalid_path', 'Upload the image to your project folder first.');
  end if;
  if (select count(*) from public.project_media where project_id = v_project.id) >= 10 then
    return api._err(400, 'too_many_images', 'A project can have at most 10 images.');
  end if;
  if coalesce(api._text(p_input, 'width'), '1') !~ '^\d{1,5}$'
     or coalesce(api._text(p_input, 'height'), '1') !~ '^\d{1,5}$' then
    return api._err(400, 'invalid_size', 'width and height must be whole numbers.');
  end if;
  v_width  := nullif(api._text(p_input, 'width'), '')::int;
  v_height := nullif(api._text(p_input, 'height'), '')::int;

  insert into public.project_media (project_id, storage_path, width, height, sort_order)
  values (
    v_project.id, v_path, nullif(v_width, 0), nullif(v_height, 0),
    (select coalesce(max(sort_order) + 1, 0) from public.project_media where project_id = v_project.id)
  )
  on conflict (project_id, storage_path) do nothing;

  -- The first image becomes the cover, or any image sent with isCover: true.
  if v_project.cover_path is null or coalesce(p_input ->> 'isCover', '') = 'true' then
    update public.projects set cover_path = v_path where id = v_project.id;
  end if;

  select * into v_project from public.projects where id = v_project.id;
  return api._ok(api._my_project(v_project));
end $$;

-- Input: { projectId }. Needs at least one image and one field.
create or replace function api.publish_project(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects := api._own_project(p_user_id, p_input);
begin
  if v_project.id is null then
    return api._err(404, 'not_found', 'Project not found.');
  end if;
  if v_project.cover_path is null and v_project.cover_style is null then
    return api._err(400, 'needs_image', 'Add at least one image before publishing.');
  end if;
  if not exists (select 1 from public.project_fields where project_id = v_project.id and confirmed) then
    return api._err(400, 'needs_field', 'Tag at least one creative field before publishing.');
  end if;

  update public.projects
     set status = 'published',
         published_at = coalesce(published_at, now())
   where id = v_project.id
  returning * into v_project;

  perform matching.recompute_breakdown(p_user_id);
  return api._ok(api._my_project(v_project));
end $$;

-- Input: { projectId }. Returns the storage paths so the caller can delete
-- the files (the browser may delete only inside its own folder).
create or replace function api.delete_project(p_user_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects := api._own_project(p_user_id, p_input);
  v_paths   jsonb;
begin
  if v_project.id is null then
    return api._err(404, 'not_found', 'Project not found.');
  end if;

  select coalesce(jsonb_agg(storage_path), '[]'::jsonb) into v_paths
    from public.project_media where project_id = v_project.id;

  delete from public.projects where id = v_project.id;
  perform matching.recompute_breakdown(p_user_id);

  return api._ok(jsonb_build_object('deleted', v_project.id, 'mediaPaths', v_paths));
end $$;

-- ── Dispatcher (replaces the Phase 1 version) ──────────────────────────────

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
    when 'get_me'                  then api.get_me(p_user_id)
    when 'update_me'               then api.update_me(p_user_id, v_input)
    when 'get_caller_context'      then api.get_caller_context(p_user_id)
    when 'create_designer_profile' then api.create_designer_profile(p_user_id, v_input)
    when 'create_company'          then api.create_company(p_user_id, v_input)
    when 'my_projects'             then api.my_projects(p_user_id, v_input)
    when 'create_project'          then api.create_project(p_user_id, v_input)
    when 'add_project_media'       then api.add_project_media(p_user_id, v_input)
    when 'publish_project'         then api.publish_project(p_user_id, v_input)
    when 'delete_project'          then api.delete_project(p_user_id, v_input)
    else api._err(404, 'unknown_endpoint', 'Unknown endpoint.')
  end;
end $$;

-- ── Access ─────────────────────────────────────────────────────────────────

revoke all on all functions in schema api from public;
revoke all on schema matching from public;
revoke all on all functions in schema matching from public;
grant execute on function api.dispatch(text, uuid, jsonb) to n8n_api;
