-- 0009_desativar_negocio.sql
-- Negócio desativado: o cliente saiu, mas pode voltar. A página sai do ar (como suspenso),
-- o negócio some da lista principal da plataforma e todos os dados ficam guardados.
-- desativado_em guarda quando saiu; volta a vazio ao reativar.

alter table negocios drop constraint if exists negocios_status_check;
alter table negocios add constraint negocios_status_check check (status in ('teste', 'ativo', 'suspenso', 'desativado'));
alter table negocios add column if not exists desativado_em timestamptz;

create or replace function privado.marcar_desativado() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status is not distinct from old.status then
    new.desativado_em := old.desativado_em;            -- só muda junto com a situação
  elsif new.status = 'desativado' then
    new.desativado_em := now();
  else
    new.desativado_em := null;
  end if;
  return new;
end $$;
revoke execute on function privado.marcar_desativado() from public, anon, authenticated;

drop trigger if exists negocios_desativado on negocios;
create trigger negocios_desativado before update on negocios
  for each row execute function privado.marcar_desativado();
