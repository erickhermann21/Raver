-- Rode no Supabase: SQL Editor > New query > cole tudo > Run

-- 1) documentos do jogo (som tocando, mesa do VJ, lista de DJs, sugestões, visual salvo)
create table if not exists public.docs(
  path text primary key,
  col text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists docs_col on public.docs(col);
alter table public.docs replica identity full;

-- donos da festa (podem nomear DJs e VJs). Troque pelo seu e-mail.
create table if not exists public.admins(email text primary key);
insert into public.admins(email) values ('seu-email@exemplo.com') on conflict do nothing;

create or replace function public.in_list(doc text) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select (data->'ids') ? auth.uid()::text from public.docs where path=doc),false) $$;
-- dono da festa (só o e-mail da tabela admins)
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.admins where lower(email)=lower(coalesce(auth.jwt()->>'email',''))) $$;
grant execute on function public.is_owner() to authenticated;
-- admin: e-mail na tabela admins (dono) ou nomeado no jogo (lista config/admins)
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.admins where lower(email)=lower(coalesce(auth.jwt()->>'email',''))) or public.in_list('config/admins') $$;

alter table public.docs enable row level security;
grant select, insert, update, delete on public.docs to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.in_list(text) to authenticated;
drop policy if exists "ler" on public.docs;
create policy "ler" on public.docs for select to authenticated using (true);
drop policy if exists "escrever" on public.docs;
create policy "escrever" on public.docs for all to authenticated
  using ( not public.in_list('config/bans') and (
    (col='config' and public.is_admin())
    or (col='stage' and path='stage/now')
    or (col='stage' and path='stage/vj' and (public.is_admin() or public.in_list('config/vjs')))
    or (col='queue')
    or (col='data' and path like 'data/users/'||auth.uid()::text||'/%')
  ))
  with check ( not public.in_list('config/bans') and (
    (col='config' and public.is_admin())
    or (col='stage' and path='stage/now')
    or (col='stage' and path='stage/vj' and (public.is_admin() or public.in_list('config/vjs')))
    or (col='queue')
    or (col='data' and path like 'data/users/'||auth.uid()::text||'/%')
  ));

-- mudanças em tempo real
do $$ begin alter publication supabase_realtime add table public.docs; exception when duplicate_object then null; end $$;

-- relógio do servidor (todo mundo ouve o mesmo ponto da música)
create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;
grant execute on function public.server_now() to authenticated, anon;

-- 2) músicas enviadas pelos DJs (público pra tocar, só logado envia)
insert into storage.buckets(id,name,public,file_size_limit) values ('musicas','musicas',true,52428800) on conflict (id) do update set public=true;
drop policy if exists "dj envia" on storage.objects;
create policy "dj envia" on storage.objects for insert to authenticated with check (bucket_id='musicas' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "todos ouvem" on storage.objects;
create policy "todos ouvem" on storage.objects for select using (bucket_id='musicas');
drop policy if exists "dj apaga" on storage.objects;
create policy "dj apaga" on storage.objects for delete to authenticated using (bucket_id='musicas' and (storage.foldername(name))[1]=auth.uid()::text);
