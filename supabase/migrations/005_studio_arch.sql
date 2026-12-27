-- Entre Nós · Estúdio 3D (Studio Arch 3D) · migração 005
-- Salva os projetos de modelagem 3D do casal e permite ver os projetos um do outro em tempo real.
-- Rode no SQL Editor do Supabase. É seguro rodar mais de uma vez. Não altera nenhuma tabela existente.
-- Regras: cada pessoa só grava e apaga os PRÓPRIOS projetos; o par só LÊ (ver ao vivo ou copiar).
-- Um projeto marcado como "privado" (shared = false) nunca aparece para o par.

-- 0) Auxiliar: casal da pessoa logada (SECURITY DEFINER evita recursão de RLS em profiles)
create or replace function public.studio_my_couple() returns uuid
language sql stable security definer set search_path = public as $$
  select couple_id from public.profiles where id = auth.uid()
$$;
revoke all on function public.studio_my_couple() from public;
grant execute on function public.studio_my_couple() to authenticated;

-- 1) Projetos
create table if not exists public.studio_projects (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null,
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_name  text,
  local_id    text not null check (char_length(local_id) between 1 and 80),
  name        text not null check (char_length(name) between 1 and 200),
  thumb       text check (thumb is null or char_length(thumb) <= 200000),
  walls       int  not null default 0,
  items       int  not null default 0,
  shared      boolean not null default true,
  client_id   text,
  version     int  not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner, local_id)
);
create index if not exists studio_projects_couple on public.studio_projects (couple_id, updated_at desc);

-- 1b) Conteúdo do projeto (JSON grande) fica em tabela separada: o tempo real só transmite os metadados leves
create table if not exists public.studio_docs (
  project_id uuid primary key references public.studio_projects(id) on delete cascade,
  doc        jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2) Modelos 3D importados (.glb) usados pelos projetos: metadados (o arquivo vai para o Storage)
create table if not exists public.studio_models (
  id         text primary key check (char_length(id) between 1 and 80),
  couple_id  uuid not null,
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  w numeric not null, h numeric not null, d numeric not null,
  category   text,
  rot        numeric default 0,
  path       text not null,
  size       bigint,
  created_at timestamptz not null default now()
);
create index if not exists studio_models_couple on public.studio_models (couple_id);

-- 3) Gatilhos: o servidor define dono, casal e nome (o app não consegue falsificar) e controla a versão
create or replace function public.studio_projects_bi() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.owner := auth.uid();
  new.couple_id := public.studio_my_couple();
  new.owner_name := (select name from public.profiles where id = auth.uid());
  new.version := 1; new.created_at := now(); new.updated_at := now();
  return new;
end $$;
create or replace function public.studio_projects_bu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.owner := old.owner; new.couple_id := old.couple_id; new.local_id := old.local_id; new.created_at := old.created_at;
  new.owner_name := coalesce((select name from public.profiles where id = old.owner), old.owner_name);
  new.version := old.version + 1; new.updated_at := now();
  return new;
end $$;
drop trigger if exists studio_projects_bi on public.studio_projects;
create trigger studio_projects_bi before insert on public.studio_projects for each row execute function public.studio_projects_bi();
drop trigger if exists studio_projects_bu on public.studio_projects;
create trigger studio_projects_bu before update on public.studio_projects for each row execute function public.studio_projects_bu();

create or replace function public.studio_models_bi() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.owner := auth.uid(); new.couple_id := public.studio_my_couple(); return new;
end $$;
drop trigger if exists studio_models_bi on public.studio_models;
create trigger studio_models_bi before insert on public.studio_models for each row execute function public.studio_models_bi();

-- 4) Acesso (RLS)
alter table public.studio_projects enable row level security;
alter table public.studio_models   enable row level security;
alter table public.studio_docs     enable row level security;

drop policy if exists studio_projects_read on public.studio_projects;
create policy studio_projects_read on public.studio_projects for select to authenticated
  using (couple_id = public.studio_my_couple() and (owner = auth.uid() or shared));
drop policy if exists studio_projects_ins on public.studio_projects;
create policy studio_projects_ins on public.studio_projects for insert to authenticated
  with check (owner = auth.uid() and couple_id = public.studio_my_couple());
drop policy if exists studio_projects_upd on public.studio_projects;
create policy studio_projects_upd on public.studio_projects for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and couple_id = public.studio_my_couple());
drop policy if exists studio_projects_del on public.studio_projects;
create policy studio_projects_del on public.studio_projects for delete to authenticated
  using (owner = auth.uid());

drop policy if exists studio_models_read on public.studio_models;
create policy studio_models_read on public.studio_models for select to authenticated
  using (couple_id = public.studio_my_couple());
drop policy if exists studio_models_ins on public.studio_models;
create policy studio_models_ins on public.studio_models for insert to authenticated
  with check (owner = auth.uid() and couple_id = public.studio_my_couple());
drop policy if exists studio_models_upd on public.studio_models;
create policy studio_models_upd on public.studio_models for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and couple_id = public.studio_my_couple());
drop policy if exists studio_models_del on public.studio_models;
create policy studio_models_del on public.studio_models for delete to authenticated
  using (owner = auth.uid());

drop policy if exists studio_docs_read on public.studio_docs;
create policy studio_docs_read on public.studio_docs for select to authenticated
  using (exists (select 1 from public.studio_projects p where p.id = project_id));
drop policy if exists studio_docs_ins on public.studio_docs;
create policy studio_docs_ins on public.studio_docs for insert to authenticated
  with check (exists (select 1 from public.studio_projects p where p.id = project_id and p.owner = auth.uid()));
drop policy if exists studio_docs_upd on public.studio_docs;
create policy studio_docs_upd on public.studio_docs for update to authenticated
  using (exists (select 1 from public.studio_projects p where p.id = project_id and p.owner = auth.uid()))
  with check (exists (select 1 from public.studio_projects p where p.id = project_id and p.owner = auth.uid()));
drop policy if exists studio_docs_del on public.studio_docs;
create policy studio_docs_del on public.studio_docs for delete to authenticated
  using (exists (select 1 from public.studio_projects p where p.id = project_id and p.owner = auth.uid()));

grant select, insert, update, delete on public.studio_projects to authenticated;
grant select, insert, update, delete on public.studio_docs     to authenticated;
grant select, insert, update, delete on public.studio_models   to authenticated;

-- 5) Storage privado para os arquivos .glb (pasta = id do casal)
insert into storage.buckets (id, name, public, file_size_limit)
values ('studio', 'studio', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists studio_files_couple on storage.objects;
create policy studio_files_couple on storage.objects for all to authenticated
  using (bucket_id = 'studio' and (storage.foldername(name))[1] = public.studio_my_couple()::text)
  with check (bucket_id = 'studio' and (storage.foldername(name))[1] = public.studio_my_couple()::text);

-- 6) Tempo real (ver os projetos do par ao vivo)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'studio_projects') then
    alter publication supabase_realtime add table public.studio_projects;
  end if;
end $$;
-- (a tabela studio_docs não entra no tempo real de propósito: o app recarrega o conteúdo quando recebe o aviso de versão nova)
