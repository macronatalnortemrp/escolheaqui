-- 0013_fidelidade.sql
-- Programa de fidelidade: a cada N atendimentos ou pedidos confirmados pelo dono, o cliente ganha um prêmio.
--   fidelidades: a regra de cada negócio (uma linha por negócio, opcional)
--   cartoes:     um por cliente e negócio, achado pelo telefone; o token é o link secreto que vai pelo WhatsApp
--   carimbos:    um por atendimento, pedido ou avulso confirmado (ou posto à mão pelo dono);
--                premio_id preenchido = carimbo já trocado por prêmio
--   premios:     cópia da regra no momento em que o cliente ganhou; mudar o programa não mexe em prêmio ganho
-- O telefone digitado na página não é conferido, então ele serve para contar, mas nunca para mostrar o cartão
-- nem usar o prêmio: isso exige o token (ou o dono, pelo painel).

-- ---------------------------------------------------------------- tabelas
create table fidelidades (
  negocio_id         uuid primary key references negocios(id) on delete cascade,
  ativo              boolean not null default true,
  meta               int not null default 10 check (meta between 2 and 30),
  servicos           uuid[] not null default '{}',   -- agendamento: quais serviços contam (vazio = todos)
  minimo_centavos    int not null default 0 check (minimo_centavos >= 0), -- pedidos: subtotal mínimo para contar
  premio_tipo        text not null default 'percentual' check (premio_tipo in ('gratis', 'percentual', 'valor')),
  premio_item_id     uuid references itens(id) on delete set null,
  premio_nome        text,                           -- cópia do nome do item grátis
  premio_centavos    int check (premio_centavos > 0),
  premio_percentual  int check (premio_percentual between 1 and 100),
  premio_max_centavos int check (premio_max_centavos > 0),
  validade_dias      int not null default 60 check (validade_dias between 1 and 365),
  ligado_em          timestamptz not null default now(),
  constraint fidelidades_premio_completo check (
    case premio_tipo when 'gratis' then premio_nome is not null and premio_centavos is not null
                     when 'percentual' then premio_percentual is not null
                     else premio_centavos is not null end)
);

create table cartoes (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios(id) on delete cascade,
  tel         text not null,                         -- só dígitos, com DDD e sem 55
  nome        text not null default '',
  token       text not null unique,
  criado_em   timestamptz not null default now(),
  unique (negocio_id, tel)
);

create table premios (
  id            uuid primary key default gen_random_uuid(),
  negocio_id    uuid not null references negocios(id) on delete cascade,
  cartao_id     uuid not null references cartoes(id) on delete cascade,
  tipo          text not null check (tipo in ('gratis', 'percentual', 'valor')),
  item_id       uuid references itens(id) on delete set null,
  nome          text,
  centavos      int,
  percentual    int,
  max_centavos  int,
  ganho_em      timestamptz not null default now(),
  vence_em      timestamptz not null,
  usado_em      timestamptz
);
create index premios_cartao on premios (cartao_id) where usado_em is null;
create index premios_negocio on premios (negocio_id);
create index premios_item on premios (item_id);

-- Atendimento avulso ligado ao serviço do catálogo, para saber se ele conta
alter table atendimentos_avulsos add column item_id uuid references itens(id) on delete set null;

create table carimbos (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references negocios(id) on delete cascade,
  cartao_id       uuid not null references cartoes(id) on delete cascade,
  agendamento_id  uuid unique references agendamentos(id) on delete cascade,
  pedido_id       uuid unique references pedidos(id) on delete cascade,
  avulso_id       uuid unique references atendimentos_avulsos(id) on delete cascade,
  premio_id       uuid references premios(id) on delete set null,
  descricao       text not null default '',
  quando          timestamptz not null default now(),
  criado_em       timestamptz not null default clock_timestamp()
);
create index carimbos_cartao on carimbos (cartao_id) where premio_id is null;
create index carimbos_premio on carimbos (premio_id);
create index carimbos_negocio on carimbos (negocio_id);

alter table agendamentos add column premio_id uuid references premios(id) on delete set null;
alter table agendamentos add column desconto_centavos int not null default 0 check (desconto_centavos >= 0);
alter table pedidos add column premio_id uuid references premios(id) on delete set null;
alter table pedidos add column desconto_centavos int not null default 0 check (desconto_centavos >= 0);
create index agendamentos_premio on agendamentos (premio_id) where premio_id is not null;
create index pedidos_premio on pedidos (premio_id) where premio_id is not null;

-- ---------------------------------------------------------------- segurança
alter table fidelidades enable row level security;
alter table cartoes     enable row level security;
alter table premios     enable row level security;
alter table carimbos    enable row level security;

-- A regra é pública (a página mostra "a cada 10 visitas..."); cartões, carimbos e prêmios, só do dono.
create policy fidelidades_publico on fidelidades for select using (ativo and privado.negocio_no_ar(negocio_id));
create policy fidelidades_membro  on fidelidades for all to authenticated
  using (privado.eh_membro(negocio_id) or privado.eh_admin())
  with check (privado.eh_membro(negocio_id) or privado.eh_admin());
-- Só leitura: quem grava são as funções abaixo
create policy cartoes_membro  on cartoes  for select to authenticated using (privado.eh_membro(negocio_id) or privado.eh_admin());
create policy premios_membro  on premios  for select to authenticated using (privado.eh_membro(negocio_id) or privado.eh_admin());
create policy carimbos_membro on carimbos for select to authenticated using (privado.eh_membro(negocio_id) or privado.eh_admin());

-- ---------------------------------------------------------------- funções internas
-- "(84) 99999-0000", "5584999990000" e "84 9999-0000" (celular sem o 9) viram o mesmo número
create or replace function privado.tel_normal(p text) returns text
language plpgsql immutable set search_path = public as $$
declare d text := regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^0+', '');
begin
  if length(d) in (12, 13) and d like '55%' then d := substr(d, 3); end if;
  if length(d) = 10 and substr(d, 3, 1) in ('6', '7', '8', '9') then d := substr(d, 1, 2) || '9' || substr(d, 3); end if;
  return case when length(d) in (10, 11) then d end;
end $$;

create or replace function privado.cartao_do_cliente(p_negocio uuid, p_tel text, p_nome text) returns uuid
language plpgsql security definer set search_path = public, privado as $$
declare v_tel text := tel_normal(p_tel); v_id uuid; u text := replace(gen_random_uuid()::text, '-', '');
begin
  if v_tel is null then return null; end if;
  insert into cartoes (negocio_id, tel, nome, token)
  values (p_negocio, v_tel, left(trim(coalesce(p_nome, '')), 80), substr(u, 1, 12) || substr(u, 21, 12))
  on conflict (negocio_id, tel) do update set nome = coalesce(nullif(excluded.nome, ''), cartoes.nome)
  returning id into v_id;
  return v_id;
end $$;

-- Troca carimbos por prêmio sempre que a meta é atingida. Trava o cartão: duas confirmações juntas não dão dois prêmios.
create or replace function privado.conferir_premio(p_cartao uuid) returns void
language plpgsql security definer set search_path = public, privado as $$
declare c cartoes; f fidelidades; v_n int; v_premio uuid; v_preco int;
begin
  select * into c from cartoes where id = p_cartao for update;
  if not found then return; end if;
  select * into f from fidelidades where negocio_id = c.negocio_id and ativo;
  if not found then return; end if;
  select count(*) into v_n from carimbos where cartao_id = c.id and premio_id is null;
  while v_n >= f.meta loop
    select coalesce(preco_promo_centavos, preco_centavos) into v_preco from itens where id = f.premio_item_id;
    insert into premios (negocio_id, cartao_id, tipo, item_id, nome, centavos, percentual, max_centavos, vence_em)
    values (c.negocio_id, c.id, f.premio_tipo,
            case when f.premio_tipo = 'gratis' then f.premio_item_id end,
            case when f.premio_tipo = 'gratis' then f.premio_nome end,
            case f.premio_tipo when 'gratis' then coalesce(v_preco, f.premio_centavos) when 'valor' then f.premio_centavos end,
            case when f.premio_tipo = 'percentual' then f.premio_percentual end,
            case when f.premio_tipo = 'percentual' then f.premio_max_centavos end,
            now() + make_interval(days => f.validade_dias))
    returning id into v_premio;
    update carimbos set premio_id = v_premio
    where id in (select id from carimbos where cartao_id = c.id and premio_id is null order by quando, criado_em limit f.meta);
    v_n := v_n - f.meta;
  end loop;
end $$;

-- Quanto vale o item grátis: o preço de quando ganhou ou o de hoje, o que for maior (aumento não estraga o prêmio)
create or replace function privado.valor_do_gratis(p premios) returns int
language sql stable security definer set search_path = public as $$
  select greatest(p.centavos, (select coalesce(i.preco_promo_centavos, i.preco_centavos) from itens i where i.id = p.item_id));
$$;

create or replace function privado.desconto_do_premio(p premios, p_base int) returns int
language sql stable security definer set search_path = public, privado as $$
  select greatest(0, least(p_base, case p.tipo
    when 'gratis' then valor_do_gratis(p)
    when 'percentual' then least(round(p_base * p.percentual / 100.0)::int, coalesce(p.max_centavos, p_base))
    else p.centavos end));
$$;

create or replace function privado.premio_json(p premios) returns jsonb
language sql stable security definer set search_path = public, privado as $$
  select jsonb_build_object('id', p.id, 'tipo', p.tipo, 'nome', p.nome, 'percentual', p.percentual,
    'centavos', case when p.tipo = 'gratis' then valor_do_gratis(p) else p.centavos end,
    'max_centavos', p.max_centavos, 'vence_em', p.vence_em);
$$;

-- Prêmio escolhido na página: confere o token do cartão, o telefone digitado e a validade, e já marca como usado
create or replace function privado.consumir_premio(p_negocio uuid, p_dados jsonb) returns premios
language plpgsql security definer set search_path = public, privado as $$
declare p premios; c cartoes;
begin
  if nullif(p_dados->>'premio_id', '') is null then return null; end if;
  select * into c from cartoes where negocio_id = p_negocio and token = p_dados->>'cartao';
  if not found then raise exception 'PREMIO_INDISPONIVEL'; end if;
  if c.tel is distinct from tel_normal(p_dados->>'cliente_tel') then raise exception 'PREMIO_OUTRO_TELEFONE'; end if;
  update premios set usado_em = now()
  where id = (p_dados->>'premio_id')::uuid and cartao_id = c.id and usado_em is null and vence_em > now()
  returning * into p;
  if not found then raise exception 'PREMIO_INDISPONIVEL'; end if;
  return p;
end $$;

-- ---------------------------------------------------------------- gatilhos
create or replace function privado.fidelidade_antes() returns trigger
language plpgsql security definer set search_path = public, privado as $$
declare i itens;
begin
  if tg_op = 'UPDATE' then new.ligado_em := case when new.ativo and not old.ativo then now() else old.ligado_em end;
  else new.ligado_em := now(); end if;
  if new.premio_tipo = 'gratis' and new.premio_item_id is not null then
    select * into i from itens where id = new.premio_item_id and negocio_id = new.negocio_id;
    if not found then raise exception 'ITEM_INVALIDO'; end if;
    new.premio_nome := i.nome;
    new.premio_centavos := nullif(coalesce(i.preco_promo_centavos, i.preco_centavos), 0);
  end if;
  return new;
end $$;
create trigger fidelidades_antes before insert or update on fidelidades
  for each row execute function privado.fidelidade_antes();

-- Meta menor ou programa religado: quem já tem carimbos suficientes ganha o prêmio na hora
create or replace function privado.fidelidade_depois() returns trigger
language plpgsql security definer set search_path = public, privado as $$
declare v uuid;
begin
  if new.ativo then
    for v in select cartao_id from carimbos where negocio_id = new.negocio_id and premio_id is null
             group by cartao_id having count(*) >= new.meta loop
      perform conferir_premio(v);
    end loop;
  end if;
  return null;
end $$;
create trigger fidelidades_depois after update of meta, ativo on fidelidades
  for each row execute function privado.fidelidade_depois();

create or replace function privado.carimbo_mudou() returns trigger
language plpgsql security definer set search_path = public, privado as $$
begin
  if tg_op = 'DELETE' then
    -- O atendimento foi desfeito: o prêmio que saiu dele volta a ser carimbos, se ainda não foi usado
    if old.premio_id is not null then delete from premios where id = old.premio_id and usado_em is null; end if;
    perform conferir_premio(old.cartao_id);
  else
    perform conferir_premio(new.cartao_id);
  end if;
  return null;
end $$;
create trigger carimbos_mudou after insert or delete on carimbos
  for each row execute function privado.carimbo_mudou();

-- Cancelado ou faltou: o prêmio volta para o cliente (com pelo menos 7 dias para usar). Desfez a falta: usa de novo.
create or replace function privado.devolver_ou_retomar_premio(p_premio uuid, p_negocio uuid, p_antes text, p_agora text) returns void
language plpgsql security definer set search_path = public, privado as $$
declare v_fora_antes boolean := p_antes in ('cancelado', 'faltou'); v_fora boolean := p_agora in ('cancelado', 'faltou');
begin
  if p_premio is null or v_fora = v_fora_antes then return; end if;
  if v_fora then
    update premios set usado_em = null, vence_em = greatest(vence_em, now() + interval '7 days')
    where id = p_premio and negocio_id = p_negocio;
  else
    update premios set usado_em = now() where id = p_premio and negocio_id = p_negocio and usado_em is null;
    if not found then raise exception 'PREMIO_JA_USADO'; end if;
  end if;
end $$;

create or replace function privado.fidelidade_agendamento() returns trigger
language plpgsql security definer set search_path = public, privado as $$
declare f fidelidades; v_fuso text; v_cartao uuid;
begin
  if tg_op = 'UPDATE' and new.premio_id is not distinct from old.premio_id then
    perform devolver_ou_retomar_premio(new.premio_id, new.negocio_id, old.status, new.status);
  end if;
  if new.status <> 'concluido' or new.premio_id is not null then
    delete from carimbos where agendamento_id = new.id;
    return null;
  end if;
  select * into f from fidelidades where negocio_id = new.negocio_id and ativo;
  if not found then return null; end if;
  select fuso into v_fuso from negocios where id = new.negocio_id;
  -- Conta a partir do dia em que o programa foi ligado
  if (lower(new.periodo) at time zone v_fuso)::date < (f.ligado_em at time zone v_fuso)::date then return null; end if;
  if cardinality(f.servicos) > 0 and not exists (
    select 1 from jsonb_array_elements(new.servicos) s where s->>'id' = any(f.servicos::text[])) then return null; end if;
  v_cartao := cartao_do_cliente(new.negocio_id, new.cliente_tel, new.cliente_nome);
  if v_cartao is null then return null; end if;
  insert into carimbos (negocio_id, cartao_id, agendamento_id, descricao, quando)
  values (new.negocio_id, v_cartao, new.id,
          left((select string_agg(s->>'nome', ' + ') from jsonb_array_elements(new.servicos) s), 120), lower(new.periodo))
  on conflict (agendamento_id) do nothing;
  return null;
end $$;
create trigger agendamentos_fidelidade after insert or update of status, premio_id on agendamentos
  for each row execute function privado.fidelidade_agendamento();

create or replace function privado.fidelidade_pedido() returns trigger
language plpgsql security definer set search_path = public, privado as $$
declare f fidelidades; v_cartao uuid;
begin
  if tg_op = 'UPDATE' and new.premio_id is not distinct from old.premio_id then
    perform devolver_ou_retomar_premio(new.premio_id, new.negocio_id, old.status, new.status);
  end if;
  if new.status <> 'concluido' or new.premio_id is not null then
    delete from carimbos where pedido_id = new.id;
    return null;
  end if;
  select * into f from fidelidades where negocio_id = new.negocio_id and ativo;
  if not found or new.subtotal_centavos < f.minimo_centavos then return null; end if;
  v_cartao := cartao_do_cliente(new.negocio_id, new.cliente_tel, new.cliente_nome);
  if v_cartao is null then return null; end if;
  insert into carimbos (negocio_id, cartao_id, pedido_id, descricao, quando)
  values (new.negocio_id, v_cartao, new.id, 'Pedido nº ' || lpad(new.numero::text, 4, '0'), new.criado_em)
  on conflict (pedido_id) do nothing;
  return null;
end $$;
create trigger pedidos_fidelidade after insert or update of status, premio_id on pedidos
  for each row execute function privado.fidelidade_pedido();

create or replace function privado.fidelidade_avulso() returns trigger
language plpgsql security definer set search_path = public, privado as $$
declare f fidelidades; v_fuso text; v_cartao uuid;
begin
  select * into f from fidelidades where negocio_id = new.negocio_id and ativo;
  if not found then return null; end if;
  select fuso into v_fuso from negocios where id = new.negocio_id;
  if (new.quando at time zone v_fuso)::date < (f.ligado_em at time zone v_fuso)::date then return null; end if;
  if cardinality(f.servicos) > 0 and (new.item_id is null or not new.item_id = any(f.servicos)) then return null; end if;
  v_cartao := cartao_do_cliente(new.negocio_id, new.cliente_tel, new.cliente_nome);
  if v_cartao is null then return null; end if;
  insert into carimbos (negocio_id, cartao_id, avulso_id, descricao, quando)
  values (new.negocio_id, v_cartao, new.id, new.descricao, new.quando)
  on conflict (avulso_id) do nothing;
  return null;
end $$;
create trigger avulsos_fidelidade after insert on atendimentos_avulsos
  for each row execute function privado.fidelidade_avulso();

revoke execute on function privado.tel_normal(text), privado.cartao_do_cliente(uuid, text, text), privado.conferir_premio(uuid),
  privado.valor_do_gratis(premios), privado.desconto_do_premio(premios, int), privado.premio_json(premios),
  privado.consumir_premio(uuid, jsonb), privado.fidelidade_antes(), privado.fidelidade_depois(), privado.carimbo_mudou(),
  privado.devolver_ou_retomar_premio(uuid, uuid, text, text), privado.fidelidade_agendamento(), privado.fidelidade_pedido(),
  privado.fidelidade_avulso() from public, anon, authenticated;

-- ---------------------------------------------------------------- página pública
-- O cartão, só para quem tem o link. Nunca devolve o telefone inteiro.
create or replace function public.cartao_fidelidade(p_slug text, p_token text) returns jsonb
language sql stable security definer set search_path = public, privado as $$
  select jsonb_build_object(
    'nome', split_part(c.nome, ' ', 1),
    'tel_final', right(c.tel, 4),
    'feitos', (select count(*) from carimbos k where k.cartao_id = c.id and k.premio_id is null),
    'premios', coalesce((select jsonb_agg(premio_json(p) order by p.vence_em) from premios p
                         where p.cartao_id = c.id and p.usado_em is null and p.vence_em > now()), '[]'),
    'historico', coalesce((select jsonb_agg(jsonb_build_object('descricao', h.descricao, 'quando', h.quando) order by h.quando desc)
                           from (select descricao, quando from carimbos k where k.cartao_id = c.id
                                 and coalesce(k.agendamento_id, k.pedido_id, k.avulso_id) is not null -- os postos à mão não têm visita
                                 order by quando desc limit 6) h), '[]'))
  from cartoes c join negocios n on n.id = c.negocio_id
  where n.slug = p_slug and n.status in ('teste', 'ativo') and c.token = p_token;
$$;
revoke execute on function public.cartao_fidelidade(text, text) from public;
grant execute on function public.cartao_fidelidade(text, text) to anon, authenticated;

-- ---------------------------------------------------------------- painel do dono
-- Lista de clientes com cartão: por busca (nome ou número) ou por uma lista de telefones (agenda e pedidos)
create or replace function public.clientes_fidelidade(p_negocio uuid, p_busca text default null, p_tels text[] default null)
returns jsonb language plpgsql stable security definer set search_path = public, privado as $$
declare r jsonb; v_num text := regexp_replace(coalesce(p_busca, ''), '\D', '', 'g');
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.ultimo desc nulls last, t.nome), '[]') into r from (
    select c.id, c.nome, c.tel, c.token,
      (select count(*) from carimbos k where k.cartao_id = c.id and k.premio_id is null) as feitos,
      (select max(k.criado_em) from carimbos k where k.cartao_id = c.id) as ultimo,
      coalesce((select jsonb_agg(premio_json(p) order by p.vence_em) from premios p
                where p.cartao_id = c.id and p.usado_em is null and p.vence_em > now()), '[]') as premios
    from cartoes c
    where c.negocio_id = p_negocio
      and (p_tels is null or c.tel in (select tel_normal(x) from unnest(p_tels) x))
      and (coalesce(trim(p_busca), '') = '' or strpos(lower(c.nome), lower(trim(p_busca))) > 0
           or (v_num <> '' and strpos(c.tel, v_num) > 0))
    order by ultimo desc nulls last, c.nome
    limit case when p_tels is null then 100 else 500 end) t;
  return r;
end $$;

-- Põe a contagem no número certo (cliente que vinha do cartão de papel, ou correção). Cria o cartão se não existir.
create or replace function public.ajustar_carimbos(p_negocio uuid, p_tel text, p_nome text, p_total int) returns uuid
language plpgsql security definer set search_path = public, privado as $$
declare v_cartao uuid; v_n int;
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if p_total is null or p_total < 0 or p_total > 30 then raise exception 'TOTAL_INVALIDO'; end if;
  v_cartao := cartao_do_cliente(p_negocio, p_tel, p_nome);
  if v_cartao is null then raise exception 'TELEFONE_INVALIDO'; end if;
  perform 1 from cartoes where id = v_cartao for update;
  select count(*) into v_n from carimbos where cartao_id = v_cartao and premio_id is null;
  if p_total > v_n then
    insert into carimbos (negocio_id, cartao_id, descricao)
    select p_negocio, v_cartao, 'Colocado pelo atendimento' from generate_series(1, p_total - v_n);
  elsif p_total < v_n then
    -- Tira primeiro os postos à mão, depois os mais recentes
    delete from carimbos where id in (
      select id from carimbos where cartao_id = v_cartao and premio_id is null
      order by (agendamento_id is null and pedido_id is null and avulso_id is null) desc, quando desc, criado_em desc
      limit v_n - p_total);
  end if;
  return v_cartao;
end $$;

-- O dono usa o prêmio do cliente: solto (na hora, no balcão) ou num horário ou pedido que ainda não terminou
create or replace function public.usar_premio(p_premio uuid, p_agendamento uuid default null, p_pedido uuid default null) returns void
language plpgsql security definer set search_path = public, privado as $$
declare p premios; c cartoes; a agendamentos; d pedidos; v_desc int;
begin
  select * into p from premios where id = p_premio for update;
  if not found or not (eh_membro(p.negocio_id) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if p.usado_em is not null or p.vence_em <= now() then raise exception 'PREMIO_INDISPONIVEL'; end if;
  select * into c from cartoes where id = p.cartao_id;
  update premios set usado_em = now() where id = p.id;

  if p_agendamento is not null then
    select * into a from agendamentos where id = p_agendamento and negocio_id = p.negocio_id for update;
    if not found or a.premio_id is not null or a.status not in ('pendente', 'confirmado')
       or tel_normal(a.cliente_tel) is distinct from c.tel then raise exception 'PREMIO_NAO_CABE'; end if;
    v_desc := desconto_do_premio(p, a.valor_centavos - a.taxa_deslocamento_centavos);
    update agendamentos set premio_id = p.id, desconto_centavos = v_desc, valor_centavos = valor_centavos - v_desc where id = a.id;
  elsif p_pedido is not null then
    select * into d from pedidos where id = p_pedido and negocio_id = p.negocio_id for update;
    if not found or d.premio_id is not null or d.status in ('concluido', 'cancelado')
       or tel_normal(d.cliente_tel) is distinct from c.tel then raise exception 'PREMIO_NAO_CABE'; end if;
    v_desc := desconto_do_premio(p, d.subtotal_centavos);
    update pedidos set premio_id = p.id, desconto_centavos = v_desc, total_centavos = total_centavos - v_desc where id = d.id;
  end if;
end $$;

revoke execute on function public.clientes_fidelidade(uuid, text, text[]), public.ajustar_carimbos(uuid, text, text, int),
  public.usar_premio(uuid, uuid, uuid) from public, anon;
grant execute on function public.clientes_fidelidade(uuid, text, text[]), public.ajustar_carimbos(uuid, text, text, int),
  public.usar_premio(uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- agendar e pedir com o prêmio
-- Iguais às versões anteriores (0003 e 0008), mais o prêmio: p_dados.cartao (token) e p_dados.premio_id
create or replace function criar_agendamento(p_slug text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  n          negocios;
  v_servs    uuid[];
  v_prof     uuid;
  v_prof_nm  text;
  v_inicio   timestamptz;
  v_fim      timestamptz;
  v_local    text := coalesce(p_dados->>'local', 'estabelecimento');
  v_taxa     int := 0;
  v_valor    int;
  v_snap     jsonb;
  v_num      int;
  v_id       uuid;
  v_premio   premios;
  v_desc     int := 0;
begin
  select * into n from negocios where slug = p_slug and status in ('teste', 'ativo') and 'agendamento' = any(modulos);
  if not found then raise exception 'NEGOCIO_INDISPONIVEL'; end if;

  if length(trim(coalesce(p_dados->>'cliente_nome', ''))) < 2 then raise exception 'NOME_OBRIGATORIO'; end if;
  if length(regexp_replace(coalesce(p_dados->>'cliente_tel', ''), '\D', '', 'g')) < 10 then raise exception 'TELEFONE_INVALIDO'; end if;

  select array_agg(x::uuid) into v_servs from jsonb_array_elements_text(p_dados->'servicos') x;
  if v_servs is null then raise exception 'SERVICO_INVALIDO'; end if;
  v_inicio := (p_dados->>'inicio')::timestamptz;

  if v_local = 'domicilio' then
    if coalesce((n.recursos->>'domicilio')::boolean, false) is false then raise exception 'DOMICILIO_INDISPONIVEL'; end if;
    if length(trim(coalesce(p_dados->>'endereco', ''))) < 6 then raise exception 'ENDERECO_OBRIGATORIO'; end if;
    v_taxa := coalesce((n.recursos->>'taxa_domicilio_centavos')::int, 0);
  elsif v_local <> 'estabelecimento' then
    raise exception 'LOCAL_INVALIDO';
  end if;

  -- O horário pedido precisa estar entre os horários livres agora
  select h.slot_profissional, h.slot_profissional_nome, h.slot_fim into v_prof, v_prof_nm, v_fim
  from horarios_livres(n.id, (v_inicio at time zone n.fuso)::date, v_servs, nullif(p_dados->>'profissional_id', '')::uuid) h
  where h.slot_inicio = v_inicio
  limit 1;
  if v_prof is null then raise exception 'HORARIO_INDISPONIVEL'; end if;

  select jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome, 'preco_centavos', i.preco_centavos, 'duracao_min', i.duracao_min)
                   order by array_position(v_servs, i.id)),
         sum(i.preco_centavos)
    into v_snap, v_valor
  from itens i where i.id = any(v_servs);

  -- Prêmio da fidelidade: só sobre os serviços, nunca sobre o deslocamento
  v_premio := consumir_premio(n.id, p_dados);
  if v_premio.id is not null then v_desc := desconto_do_premio(v_premio, v_valor); end if;

  v_num := _proximo_numero(n.id, 'agendamento');
  begin
    insert into agendamentos (negocio_id, numero, profissional_id, servicos, periodo, valor_centavos,
                              taxa_deslocamento_centavos, local, endereco, cor_esmalte, observacao,
                              cliente_nome, cliente_tel, premio_id, desconto_centavos)
    values (n.id, v_num, v_prof, v_snap, tstzrange(v_inicio, v_fim), v_valor + v_taxa - v_desc, v_taxa, v_local,
            nullif(trim(p_dados->>'endereco'), ''), nullif(trim(p_dados->>'cor_esmalte'), ''),
            nullif(trim(p_dados->>'observacao'), ''), trim(p_dados->>'cliente_nome'), trim(p_dados->>'cliente_tel'),
            v_premio.id, v_desc)
    returning id into v_id;
  exception when exclusion_violation then
    -- Dois clientes clicaram no mesmo horário ao mesmo tempo: o banco barrou o segundo
    raise exception 'HORARIO_INDISPONIVEL';
  end;

  return jsonb_build_object(
    'id', v_id, 'numero', v_num, 'negocio', n.nome, 'whatsapp', n.whatsapp, 'fuso', n.fuso, 'endereco_negocio', n.endereco,
    'profissional', v_prof_nm, 'servicos', v_snap, 'inicio', v_inicio, 'fim', v_fim,
    'valor_centavos', v_valor + v_taxa - v_desc, 'desconto_centavos', v_desc, 'taxa_deslocamento_centavos', v_taxa, 'local', v_local);
end $$;

create or replace function criar_pedido(p_slug text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  n         negocios;
  linha     jsonb;
  it        itens;
  va        variacoes;
  g         grupos_opcoes;
  v_qtd     int;
  v_ops     uuid[];
  v_unit    int;
  v_extra   int;
  v_nomes   jsonb;
  v_itens   jsonb := '[]';
  v_sub     int := 0;
  v_taxa    int := 0;
  v_ent     text := coalesce(p_dados->>'entrega', 'retirada');
  v_pag     text := p_dados->>'pagamento';
  v_num     int;
  v_id      uuid;
  v_cnt     int;
  v_premio  premios;
  v_desc    int := 0;
begin
  select * into n from negocios where slug = p_slug and status in ('teste', 'ativo') and 'pedidos' = any(modulos);
  if not found then raise exception 'NEGOCIO_INDISPONIVEL'; end if;

  if length(trim(coalesce(p_dados->>'cliente_nome', ''))) < 2 then raise exception 'NOME_OBRIGATORIO'; end if;
  if length(regexp_replace(coalesce(p_dados->>'cliente_tel', ''), '\D', '', 'g')) < 10 then raise exception 'TELEFONE_INVALIDO'; end if;
  if v_pag is null or not (v_pag = any(n.formas_pagamento)) then raise exception 'PAGAMENTO_INVALIDO'; end if;
  if jsonb_array_length(coalesce(p_dados->'itens', '[]')) = 0 then raise exception 'PEDIDO_VAZIO'; end if;

  for linha in select * from jsonb_array_elements(p_dados->'itens') loop
    select * into it from itens
    where id = (linha->>'item_id')::uuid and negocio_id = n.id and tipo = 'produto' and ativo;
    if not found then raise exception 'ITEM_INDISPONIVEL'; end if;

    v_qtd := coalesce((linha->>'quantidade')::int, 1);
    if v_qtd < 1 or v_qtd > 99 then raise exception 'QUANTIDADE_INVALIDA'; end if;

    v_unit := coalesce(it.preco_promo_centavos, it.preco_centavos);
    v_nomes := '[]';

    -- Variação (cor e tamanho): obrigatória se o item tiver variações; baixa o estoque
    va := null;
    if exists (select 1 from variacoes where item_id = it.id and ativo) then
      select * into va from variacoes where id = (linha->>'variacao_id')::uuid and item_id = it.id and ativo;
      if not found then raise exception 'VARIACAO_INVALIDA'; end if;
      if va.estoque is not null then
        update variacoes set estoque = estoque - v_qtd where id = va.id and estoque >= v_qtd;
        if not found then raise exception 'SEM_ESTOQUE'; end if;
      end if;
      v_unit := v_unit + va.preco_extra_centavos;
    end if;

    -- Opções: todas precisam ser deste item; respeitar mínimo e máximo de cada grupo
    select coalesce(array_agg(x::uuid), '{}') into v_ops from jsonb_array_elements_text(coalesce(linha->'opcoes', '[]')) x;
    select count(*) into v_cnt from opcoes o join grupos_opcoes gr on gr.id = o.grupo_id
    where o.id = any(v_ops) and gr.item_id = it.id and o.ativo;
    if v_cnt <> cardinality(v_ops) then raise exception 'OPCAO_INVALIDA'; end if;

    for g in select * from grupos_opcoes where item_id = it.id loop
      select count(*) into v_cnt from opcoes where grupo_id = g.id and id = any(v_ops);
      if v_cnt < g.min or v_cnt > g.max then
        raise exception 'OPCAO_OBRIGATORIA' using detail = g.nome;
      end if;
    end loop;

    select coalesce(sum(o.preco_extra_centavos), 0),
           coalesce(jsonb_agg(o.nome order by gr.ordem, o.ordem), '[]')
      into v_extra, v_nomes
    from opcoes o join grupos_opcoes gr on gr.id = o.grupo_id
    where o.id = any(v_ops);
    v_unit := v_unit + v_extra;

    v_itens := v_itens || jsonb_build_object(
      'item_id', it.id, 'variacao_id', va.id, 'nome', it.nome, 'quantidade', v_qtd,
      'variacao', case when va.id is null then null else concat_ws(', ', va.cor, va.tamanho) end,
      'opcoes', v_nomes, 'observacao', nullif(trim(linha->>'observacao'), ''),
      'unitario_centavos', v_unit, 'total_centavos', v_unit * v_qtd);
    v_sub := v_sub + v_unit * v_qtd;
  end loop;

  if v_ent = 'entrega' then
    if coalesce((n.entrega->>'entrega')::boolean, false) is false then raise exception 'ENTREGA_INDISPONIVEL'; end if;
    if length(trim(coalesce(p_dados->>'endereco', ''))) < 6 then raise exception 'ENDERECO_OBRIGATORIO'; end if;
    select (t->>'taxa_centavos')::int into v_taxa
    from jsonb_array_elements(coalesce(n.entrega->'taxas', '[]')) t
    where lower(t->>'bairro') = lower(trim(coalesce(p_dados->>'bairro', '')))
    limit 1;
    v_taxa := coalesce(v_taxa, (n.entrega->>'taxa_padrao_centavos')::int, 0);
  elsif v_ent = 'retirada' then
    if coalesce((n.entrega->>'retirada')::boolean, true) is false then raise exception 'RETIRADA_INDISPONIVEL'; end if;
  else
    raise exception 'ENTREGA_INVALIDA';
  end if;

  -- Prêmio da fidelidade: só sobre os produtos, nunca sobre a taxa de entrega
  v_premio := consumir_premio(n.id, p_dados);
  if v_premio.id is not null then v_desc := desconto_do_premio(v_premio, v_sub); end if;

  v_num := _proximo_numero(n.id, 'pedido');
  insert into pedidos (negocio_id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, taxa_centavos,
                       total_centavos, pagamento, troco_para_centavos, entrega, bairro, endereco, observacao,
                       premio_id, desconto_centavos)
  values (n.id, v_num, trim(p_dados->>'cliente_nome'), trim(p_dados->>'cliente_tel'), v_itens, v_sub, v_taxa,
          v_sub + v_taxa - v_desc, v_pag,
          case when v_pag = 'dinheiro' then (p_dados->>'troco_para_centavos')::int end,
          v_ent, nullif(trim(p_dados->>'bairro'), ''), nullif(trim(p_dados->>'endereco'), ''),
          nullif(trim(p_dados->>'observacao'), ''), v_premio.id, v_desc)
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id, 'numero', v_num, 'negocio', n.nome, 'whatsapp', n.whatsapp, 'endereco_negocio', n.endereco,
    'pix_chave', n.pix_chave, 'itens', v_itens, 'subtotal_centavos', v_sub, 'taxa_centavos', v_taxa,
    'desconto_centavos', v_desc, 'total_centavos', v_sub + v_taxa - v_desc, 'entrega', v_ent, 'pagamento', v_pag);
end $$;
