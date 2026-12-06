-- 0002_seguranca.sql
-- Row Level Security: cada dono só enxerga o próprio negócio; o público só lê o catálogo
-- de negócios no ar; pedidos e agendamentos só entram pelas funções do arquivo 0003.

create or replace function eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins_plataforma where usuario_id = auth.uid());
$$;

create or replace function eh_membro(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where negocio_id = p_negocio and usuario_id = auth.uid());
$$;

create or replace function negocio_no_ar(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from negocios where id = p_negocio and status in ('teste', 'ativo'));
$$;

-- O dono não pode mudar plano, segmento, tema nem recursos: isso é só no painel da plataforma
create or replace function proteger_campos_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() and (
       new.status      is distinct from old.status
    or new.vence_em    is distinct from old.vence_em
    or new.segmento_id is distinct from old.segmento_id
    or new.tema        is distinct from old.tema
    or new.modulos     is distinct from old.modulos
    or new.recursos    is distinct from old.recursos
    or new.slug        is distinct from old.slug
  ) then
    raise exception 'CAMPO_SO_ADMIN' using hint = 'Plano, segmento, tema, recursos e link só mudam no painel da plataforma';
  end if;
  return new;
end $$;
create trigger negocios_protege before update on negocios
  for each row execute function proteger_campos_admin();

-- Liga o RLS em todas as tabelas
alter table segmentos             enable row level security;
alter table negocios              enable row level security;
alter table admins_plataforma     enable row level security;
alter table membros               enable row level security;
alter table convites              enable row level security;
alter table contadores            enable row level security;
alter table categorias            enable row level security;
alter table itens                 enable row level security;
alter table variacoes             enable row level security;
alter table fotos                 enable row level security;
alter table grupos_opcoes         enable row level security;
alter table opcoes                enable row level security;
alter table profissionais         enable row level security;
alter table profissional_servicos enable row level security;
alter table expedientes           enable row level security;
alter table bloqueios             enable row level security;
alter table pedidos               enable row level security;
alter table agendamentos          enable row level security;

-- Segmentos: todos leem, só o admin altera
create policy segmentos_ler   on segmentos for select using (true);
create policy segmentos_admin on segmentos for all using (eh_admin()) with check (eh_admin());

-- Negócios
create policy negocios_publico on negocios for select using (status in ('teste', 'ativo'));
create policy negocios_membro  on negocios for select using (eh_membro(id));
create policy negocios_dono    on negocios for update using (eh_membro(id)) with check (eh_membro(id));
create policy negocios_admin   on negocios for all using (eh_admin()) with check (eh_admin());

-- Tabelas internas: só o admin (as funções security definer cuidam do resto)
create policy admins_admin     on admins_plataforma for all using (eh_admin()) with check (eh_admin());
create policy membros_proprio  on membros for select using (usuario_id = auth.uid());
create policy membros_admin    on membros for all using (eh_admin()) with check (eh_admin());
create policy convites_admin   on convites for all using (eh_admin()) with check (eh_admin());
create policy contadores_admin on contadores for all using (eh_admin()) with check (eh_admin());

-- Catálogo e agenda: público lê o que está ativo em negócio no ar; dono e admin fazem tudo
do $$
declare t text;
begin
  foreach t in array array['categorias', 'itens', 'variacoes', 'fotos', 'grupos_opcoes', 'opcoes',
                           'profissionais', 'profissional_servicos', 'expedientes'] loop
    execute format('create policy %1$s_publico on %1$s for select using (negocio_no_ar(negocio_id))', t);
    execute format('create policy %1$s_membro on %1$s for all using (eh_membro(negocio_id)) with check (eh_membro(negocio_id))', t);
    execute format('create policy %1$s_admin on %1$s for all using (eh_admin()) with check (eh_admin())', t);
  end loop;
end $$;

-- Bloqueios, pedidos e agendamentos: só dono e admin leem e alteram (o público usa as funções)
do $$
declare t text;
begin
  foreach t in array array['bloqueios', 'pedidos', 'agendamentos'] loop
    execute format('create policy %1$s_membro on %1$s for all using (eh_membro(negocio_id)) with check (eh_membro(negocio_id))', t);
    execute format('create policy %1$s_admin on %1$s for all using (eh_admin()) with check (eh_admin())', t);
  end loop;
end $$;
