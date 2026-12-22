-- Atualização: ADMs nomeados no jogo e banimento
create or replace function public.in_list(doc text) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select (data->'ids') ? auth.uid()::text from public.docs where path=doc),false) $$;
-- dono da festa (só o e-mail da tabela admins)
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.admins where lower(email)=lower(coalesce(auth.jwt()->>'email',''))) $$;
grant execute on function public.is_owner() to authenticated;
-- admin: e-mail na tabela admins (dono) ou nomeado no jogo (lista config/admins)
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.admins where lower(email)=lower(coalesce(auth.jwt()->>'email',''))) or public.in_list('config/admins') $$;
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
