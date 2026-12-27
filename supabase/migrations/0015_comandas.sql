-- 0015_comandas.sql
-- Pedidos de quem está na loja (lanchonete). O centro é a comanda: uma conta aberta com um número, um nome ou os dois.
--   atendimento_mesa: as escolhas de cada dono (uma linha por negócio; sem linha = desligado, nada muda)
--   comandas:         a conta; só pode haver uma aberta por número
--   pedidos:          entrega = 'mesa' e comanda_id; o pagamento pode ficar para o fim (nulo até receber)
-- O QR code é só um dos jeitos de lançar pedido na comanda. O link dele leva o número e um código que só o dono
-- consegue gerar: quem não viu o QR code não descobre o de outra mesa.
-- Venda da mesa entra no faturamento quando é paga.

-- ---------------------------------------------------------------- tabelas
create table atendimento_mesa (
  negocio_id     uuid primary key references negocios(id) on delete cascade,
  ativo          boolean not null default false,
  qr             boolean not null default false,                 -- o cliente também pede, pelo QR code
  identificacao  text not null default 'mesa' check (identificacao in ('mesa', 'objeto', 'nome')),
  quantidade     int not null default 10 check (quantidade between 1 and 200),
  aceite         text not null default 'manual' check (aceite in ('manual', 'automatico')),
  pagamento      text not null default 'final' check (pagamento in ('final', 'na_hora')),
  segredo        text not null default replace(gen_random_uuid()::text, '-', '')
);

create table comandas (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios(id) on delete cascade,
  numero      int check (numero between 1 and 999),
  nome        text not null default '',
  status      text not null default 'aberta' check (status in ('aberta', 'fechada', 'cancelada', 'juntada')),
  token       text not null unique default replace(gen_random_uuid()::text, '-', ''),  -- acompanha a conta no celular do cliente
  juntada_em  uuid references comandas(id) on delete set null,
  aberta_em   timestamptz not null default now(),
  fechada_em  timestamptz,
  constraint comandas_identificada check (numero is not null or length(trim(nome)) >= 2)
);
create unique index comandas_uma_por_numero on comandas (negocio_id, numero) where status = 'aberta' and numero is not null;
create index comandas_negocio on comandas (negocio_id, status, fechada_em desc);
create index comandas_juntada on comandas (juntada_em) where juntada_em is not null;

alter table pedidos
  add column comanda_id uuid references comandas(id) on delete cascade,
  add column origem     text not null default 'site' check (origem in ('site', 'equipe', 'qr')),
  add column aceito     boolean not null default true,           -- falso = pedido do QR code esperando o dono
  add column pago_em    timestamptz,
  alter column pagamento drop not null,
  drop constraint pedidos_entrega_check,
  add constraint pedidos_entrega_check check (entrega in ('retirada', 'entrega', 'mesa')),
  add constraint pedidos_pagamento_definido check (pagamento is not null or entrega = 'mesa');
create index pedidos_comanda on pedidos (comanda_id) where comanda_id is not null;

-- ---------------------------------------------------------------- segurança
alter table atendimento_mesa enable row level security;
alter table comandas         enable row level security;
create policy atendimento_mesa_membro on atendimento_mesa for all to authenticated
  using (privado.eh_membro(negocio_id) or privado.eh_admin())
  with check (privado.eh_membro(negocio_id) or privado.eh_admin());
-- Só leitura: quem grava são as funções abaixo
create policy comandas_membro on comandas for select to authenticated using (privado.eh_membro(negocio_id) or privado.eh_admin());

-- ---------------------------------------------------------------- itens do pedido (compartilhado com criar_pedido)
-- Confere itens, variações e opções, baixa o estoque e calcula o preço. Devolve {itens, subtotal}.
create or replace function privado.montar_itens(p_negocio uuid, p_itens jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  linha   jsonb;
  it      itens;
  va      variacoes;
  g       grupos_opcoes;
  v_qtd   int;
  v_ops   uuid[];
  v_unit  int;
  v_extra int;
  v_nomes jsonb;
  v_itens jsonb := '[]';
  v_sub   int := 0;
  v_cnt   int;
begin
  if jsonb_array_length(coalesce(p_itens, '[]')) = 0 then raise exception 'PEDIDO_VAZIO'; end if;
  for linha in select * from jsonb_array_elements(p_itens) loop
    select * into it from itens
    where id = (linha->>'item_id')::uuid and negocio_id = p_negocio and tipo = 'produto' and ativo;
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
  return jsonb_build_object('itens', v_itens, 'subtotal', v_sub);
end $$;

-- Igual a 0013; só a montagem dos itens foi para a função acima
create or replace function criar_pedido(p_slug text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  n         negocios;
  v_montado jsonb;
  v_itens   jsonb;
  v_sub     int;
  v_taxa    int := 0;
  v_ent     text := coalesce(p_dados->>'entrega', 'retirada');
  v_pag     text := p_dados->>'pagamento';
  v_num     int;
  v_id      uuid;
  v_premio  premios;
  v_desc    int := 0;
begin
  select * into n from negocios where slug = p_slug and status in ('teste', 'ativo') and 'pedidos' = any(modulos);
  if not found then raise exception 'NEGOCIO_INDISPONIVEL'; end if;

  if length(trim(coalesce(p_dados->>'cliente_nome', ''))) < 2 then raise exception 'NOME_OBRIGATORIO'; end if;
  if length(regexp_replace(coalesce(p_dados->>'cliente_tel', ''), '\D', '', 'g')) < 10 then raise exception 'TELEFONE_INVALIDO'; end if;
  if v_pag is null or not (v_pag = any(n.formas_pagamento)) then raise exception 'PAGAMENTO_INVALIDO'; end if;

  v_montado := privado.montar_itens(n.id, p_dados->'itens');
  v_itens := v_montado->'itens';
  v_sub := (v_montado->>'subtotal')::int;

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

-- ---------------------------------------------------------------- funções internas da mesa
-- O código do QR code: muda de número para número e não dá para adivinhar. Número 0 = QR code único, sem número.
create or replace function privado.codigo_mesa(p_segredo text, p_numero int) returns text
language sql immutable set search_path = '' as $$ select substr(md5(p_segredo || ':' || p_numero), 1, 10) $$;

-- A comanda aberta deste número, ou uma nova. Sem número, sempre uma nova.
create or replace function privado.comanda_para(p_negocio uuid, p_numero int, p_nome text) returns comandas
language plpgsql security definer set search_path = public as $$
declare c comandas; v_nome text := left(trim(coalesce(p_nome, '')), 60);
begin
  if p_numero is null and length(v_nome) < 2 then raise exception 'NOME_OBRIGATORIO'; end if;
  if p_numero not between 1 and 999 then raise exception 'MESA_INVALIDA'; end if;
  insert into comandas (negocio_id, numero, nome) values (p_negocio, p_numero, v_nome)
  on conflict (negocio_id, numero) where status = 'aberta' and numero is not null
  do update set nome = coalesce(nullif(comandas.nome, ''), excluded.nome)
  returning * into c;
  return c;
end $$;

-- Segue as contas juntadas até a que vale
create or replace function privado.comanda_do_token(p_negocio uuid, p_token text) returns comandas
language sql stable security definer set search_path = public as $$
  with recursive r as (
    select c.*, 1 as n from comandas c where c.negocio_id = p_negocio and c.token = p_token
    union all
    select c.*, r.n + 1 from comandas c join r on c.id = r.juntada_em where r.status = 'juntada' and r.n < 20
  )
  select c from comandas c where c.id = (select id from r order by n desc limit 1);
$$;

create or replace function privado.gravar_pedido_mesa(c comandas, p_dados jsonb, p_origem text, p_aceito boolean, p_pagamento text, p_pago boolean)
returns pedidos language plpgsql security definer set search_path = public, privado as $$
declare v jsonb; p pedidos;
begin
  v := montar_itens(c.negocio_id, p_dados->'itens');
  insert into pedidos (negocio_id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, total_centavos, pagamento,
                       entrega, observacao, comanda_id, origem, aceito, pago_em)
  values (c.negocio_id, _proximo_numero(c.negocio_id, 'pedido'),
          left(coalesce(nullif(trim(p_dados->>'cliente_nome'), ''), c.nome), 60), '', v->'itens', (v->>'subtotal')::int, (v->>'subtotal')::int,
          p_pagamento, 'mesa', nullif(left(trim(p_dados->>'observacao'), 200), ''), c.id, p_origem, p_aceito,
          case when p_pago then now() end)
  returning * into p;
  return p;
end $$;

-- Trava a comanda e confere se quem chama pode mexer nela e se ela está aberta
create or replace function privado.minha_comanda_aberta(p_comanda uuid) returns comandas
language plpgsql security definer set search_path = public, privado as $$
declare c comandas;
begin
  select * into c from comandas where id = p_comanda for update;
  if not found or not (eh_membro(c.negocio_id) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if c.status <> 'aberta' then raise exception 'COMANDA_FECHADA'; end if;
  return c;
end $$;

-- Conta que ficou sem nenhum pedido some da lista; no pagamento na hora, tudo pago e entregue fecha a conta sozinho.
create or replace function privado.conferir_comanda() returns trigger
language plpgsql security definer set search_path = public as $$
declare c comandas;
begin
  if new.comanda_id is null then return null; end if;
  select * into c from comandas where id = new.comanda_id for update;
  if c.status is distinct from 'aberta' then return null; end if;
  if not exists (select 1 from pedidos where comanda_id = c.id and status <> 'cancelado') then
    update comandas set status = 'cancelada', fechada_em = now() where id = c.id;
  elsif exists (select 1 from atendimento_mesa where negocio_id = c.negocio_id and pagamento = 'na_hora')
    and not exists (select 1 from pedidos where comanda_id = c.id and status <> 'cancelado'
                    and (status <> 'concluido' or pago_em is null)) then
    update comandas set status = 'fechada', fechada_em = now() where id = c.id;
  end if;
  return null;
end $$;
create trigger pedidos_comanda after update of status, pago_em on pedidos
  for each row when (new.comanda_id is not null) execute function privado.conferir_comanda();

revoke execute on function privado.montar_itens(uuid, jsonb), privado.codigo_mesa(text, int), privado.comanda_para(uuid, int, text),
  privado.comanda_do_token(uuid, text), privado.gravar_pedido_mesa(comandas, jsonb, text, boolean, text, boolean),
  privado.minha_comanda_aberta(uuid), privado.conferir_comanda() from public, anon, authenticated;

-- ---------------------------------------------------------------- equipe
-- p_dados: comanda_id (conta já aberta) ou mesa e/ou cliente_nome; itens; observacao; pagamento (preenchido = já recebeu)
create or replace function public.lancar_pedido_mesa(p_negocio uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare c comandas; p pedidos; v_pag text := nullif(p_dados->>'pagamento', '');
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if not exists (select 1 from atendimento_mesa where negocio_id = p_negocio and ativo) then raise exception 'COMANDAS_DESLIGADAS'; end if;
  if v_pag not in ('pix', 'cartao', 'dinheiro') then raise exception 'PAGAMENTO_INVALIDO'; end if;
  if nullif(p_dados->>'comanda_id', '') is not null then
    c := minha_comanda_aberta((p_dados->>'comanda_id')::uuid);
    if c.negocio_id <> p_negocio then raise exception 'SEM_PERMISSAO'; end if;
  else
    c := comanda_para(p_negocio, (p_dados->>'mesa')::int, p_dados->>'cliente_nome');
  end if;
  p := gravar_pedido_mesa(c, p_dados, 'equipe', true, v_pag, v_pag is not null);
  return jsonb_build_object('comanda_id', c.id, 'pedido_id', p.id, 'numero', p.numero, 'total_centavos', p.total_centavos);
end $$;

-- p_total é o que estava na tela: se entrou pedido nesse meio-tempo, avisa em vez de cobrar errado
create or replace function public.fechar_comanda(p_comanda uuid, p_pagamento text, p_total int) returns void
language plpgsql security definer set search_path = public, privado as $$
declare c comandas; v_receber int;
begin
  c := minha_comanda_aberta(p_comanda);
  if exists (select 1 from pedidos where comanda_id = c.id and not aceito and status <> 'cancelado') then raise exception 'PEDIDO_SEM_ACEITE'; end if;
  select coalesce(sum(total_centavos), 0) into v_receber from pedidos where comanda_id = c.id and status <> 'cancelado' and pago_em is null;
  if v_receber is distinct from p_total then raise exception 'CONTA_MUDOU'; end if;
  if v_receber > 0 and (p_pagamento is null or p_pagamento not in ('pix', 'cartao', 'dinheiro')) then raise exception 'PAGAMENTO_INVALIDO'; end if;
  update comandas set status = 'fechada', fechada_em = now() where id = c.id;
  update pedidos set status = 'concluido', pagamento = case when pago_em is null then coalesce(p_pagamento, pagamento) else pagamento end,
                     pago_em = coalesce(pago_em, now())
  where comanda_id = c.id and status <> 'cancelado';
end $$;

-- Fechou por engano: o que foi recebido no fechamento volta a ficar em aberto
create or replace function public.reabrir_comanda(p_comanda uuid) returns void
language plpgsql security definer set search_path = public, privado as $$
declare c comandas;
begin
  select * into c from comandas where id = p_comanda for update;
  if not found or not (eh_membro(c.negocio_id) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if c.status <> 'fechada' then raise exception 'COMANDA_FECHADA'; end if;
  update pedidos set pago_em = null, pagamento = null where comanda_id = c.id and pago_em = c.fechada_em;
  update comandas set status = 'aberta', fechada_em = null where id = c.id;
exception when unique_violation then raise exception 'MESA_OCUPADA';
end $$;

create or replace function public.cancelar_comanda(p_comanda uuid) returns void
language plpgsql security definer set search_path = public, privado as $$
declare c comandas;
begin
  c := minha_comanda_aberta(p_comanda);
  if exists (select 1 from pedidos where comanda_id = c.id and status <> 'cancelado' and pago_em is not null) then raise exception 'COMANDA_PAGA'; end if;
  update comandas set status = 'cancelada', fechada_em = now() where id = c.id;
  update pedidos set status = 'cancelado' where comanda_id = c.id and status <> 'cancelado';
end $$;

create or replace function public.mudar_comanda(p_comanda uuid, p_mesa int, p_nome text) returns void
language plpgsql security definer set search_path = public, privado as $$
declare c comandas; v_nome text := left(trim(coalesce(p_nome, '')), 60);
begin
  c := minha_comanda_aberta(p_comanda);
  if p_mesa is null and length(v_nome) < 2 then raise exception 'NOME_OBRIGATORIO'; end if;
  if p_mesa not between 1 and 999 then raise exception 'MESA_INVALIDA'; end if;
  update comandas set numero = p_mesa, nome = v_nome where id = c.id;
exception when unique_violation then raise exception 'MESA_OCUPADA';
end $$;

create or replace function public.juntar_comandas(p_de uuid, p_para uuid) returns void
language plpgsql security definer set search_path = public, privado as $$
declare a comandas; b comandas;
begin
  if p_de = p_para then raise exception 'COMANDA_FECHADA'; end if;
  perform 1 from comandas where id in (p_de, p_para) order by id for update;  -- sempre na mesma ordem: duas pessoas juntando não se travam
  a := minha_comanda_aberta(p_de);
  b := minha_comanda_aberta(p_para);
  if a.negocio_id <> b.negocio_id then raise exception 'SEM_PERMISSAO'; end if;
  update pedidos set comanda_id = b.id where comanda_id = a.id;
  update comandas set status = 'juntada', juntada_em = b.id, fechada_em = now() where id = a.id;
  update comandas set nome = a.nome where id = b.id and nome = '';
end $$;

-- Tira unidades de um item e devolve ao estoque. p_linha começa em 0; p_nome confere se a lista ainda é a da tela.
create or replace function public.tirar_item(p_pedido uuid, p_linha int, p_nome text, p_quantidade int) returns void
language plpgsql security definer set search_path = public, privado as $$
declare p pedidos; i jsonb; v_qtd int; v_itens jsonb; v_sub int;
begin
  perform minha_comanda_aberta((select comanda_id from pedidos where id = p_pedido));
  select * into p from pedidos where id = p_pedido for update;
  if p.pago_em is not null then raise exception 'COMANDA_PAGA'; end if;
  i := p.itens->p_linha;
  if p.status = 'cancelado' or p_linha < 0 or i is null or i->>'nome' is distinct from p_nome then raise exception 'CONTA_MUDOU'; end if;
  v_qtd := (i->>'quantidade')::int;
  if p_quantidade is null or p_quantidade < 1 or p_quantidade > v_qtd then raise exception 'QUANTIDADE_INVALIDA'; end if;

  if p_quantidade = v_qtd and jsonb_array_length(p.itens) = 1 then
    update pedidos set status = 'cancelado' where id = p.id;  -- era o último item: o gatilho devolve o estoque
    return;
  end if;
  v_itens := case when p_quantidade = v_qtd then p.itens - p_linha
             else jsonb_set(p.itens, array[p_linha::text], i || jsonb_build_object('quantidade', v_qtd - p_quantidade,
                            'total_centavos', (i->>'unitario_centavos')::int * (v_qtd - p_quantidade))) end;
  select sum((x->>'total_centavos')::int) into v_sub from jsonb_array_elements(v_itens) x;
  update pedidos set itens = v_itens, subtotal_centavos = v_sub, total_centavos = v_sub where id = p.id;
  update variacoes set estoque = estoque + p_quantidade
  where id = (i->>'variacao_id')::uuid and negocio_id = p.negocio_id and estoque is not null;
end $$;

-- Os códigos para montar os QR codes de impressão
create or replace function public.codigos_das_mesas(p_negocio uuid) returns jsonb
language plpgsql stable security definer set search_path = public, privado as $$
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('mesa', x, 'codigo', codigo_mesa(a.segredo, x)) order by x), '[]')
          from atendimento_mesa a, generate_series(0, a.quantidade) x where a.negocio_id = p_negocio);
end $$;

revoke execute on function public.lancar_pedido_mesa(uuid, jsonb), public.fechar_comanda(uuid, text, int), public.reabrir_comanda(uuid),
  public.cancelar_comanda(uuid), public.mudar_comanda(uuid, int, text), public.juntar_comandas(uuid, uuid),
  public.tirar_item(uuid, int, text, int), public.codigos_das_mesas(uuid) from public, anon;
grant execute on function public.lancar_pedido_mesa(uuid, jsonb), public.fechar_comanda(uuid, text, int), public.reabrir_comanda(uuid),
  public.cancelar_comanda(uuid), public.mudar_comanda(uuid, int, text), public.juntar_comandas(uuid, uuid),
  public.tirar_item(uuid, int, text, int), public.codigos_das_mesas(uuid) to authenticated;

-- ---------------------------------------------------------------- cliente, pelo QR code
-- Nulo = QR code que não vale (desligado ou código errado). mesa 0 = QR code único: o cliente se identifica pelo nome.
create or replace function public.mesa_do_qr(p_slug text, p_mesa int, p_codigo text) returns jsonb
language sql stable security definer set search_path = public, privado as $$
  select jsonb_build_object('mesa', p_mesa, 'aceite', a.aceite, 'pagamento', a.pagamento)
  from negocios n join atendimento_mesa a on a.negocio_id = n.id
  where n.slug = p_slug and situacao_no_ar(n.status, n.vence_em) and 'pedidos' = any(n.modulos)
    and a.ativo and a.qr and codigo_mesa(a.segredo, p_mesa) = p_codigo;
$$;

-- p_dados: mesa, codigo, comanda (token da conta neste celular, opcional), cliente_nome, itens, observacao, pagamento
create or replace function public.pedir_na_mesa(p_slug text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare n negocios; q jsonb; c comandas; p pedidos; v_mesa int := (p_dados->>'mesa')::int; v_pag text;
begin
  q := mesa_do_qr(p_slug, v_mesa, p_dados->>'codigo');
  if q is null then raise exception 'QR_INVALIDO'; end if;
  select * into n from negocios where slug = p_slug;
  if q->>'pagamento' = 'na_hora' then
    v_pag := p_dados->>'pagamento';
    if v_pag is null or not (v_pag = any(n.formas_pagamento)) then raise exception 'PAGAMENTO_INVALIDO'; end if;
  end if;
  -- A trava faz os limites valerem mesmo com muitos pedidos ao mesmo tempo
  perform pg_advisory_xact_lock(hashtext('mesa:' || n.id));
  if (select count(*) from pedidos where negocio_id = n.id and origem = 'qr' and not aceito and status = 'novo') >= 60 then
    raise exception 'MUITOS_PEDIDOS';
  end if;

  -- A conta que este celular já tem aberta vem primeiro: ela pode ter mudado de mesa ou sido juntada
  if nullif(p_dados->>'comanda', '') is not null then c := comanda_do_token(n.id, p_dados->>'comanda'); end if;
  if c.id is not null then select * into c from comandas where id = c.id for update; end if;
  if c.id is null or c.status <> 'aberta' then c := comanda_para(n.id, nullif(v_mesa, 0), p_dados->>'cliente_nome'); end if;
  if (select count(*) from pedidos where comanda_id = c.id and origem = 'qr' and criado_em > now() - interval '10 minutes') >= 10 then
    raise exception 'MUITOS_PEDIDOS';
  end if;

  p := gravar_pedido_mesa(c, p_dados, 'qr', q->>'aceite' = 'automatico', v_pag, false);
  return jsonb_build_object('comanda', c.token, 'numero', p.numero, 'total_centavos', p.total_centavos, 'aceito', p.aceito);
end $$;

-- A conta no celular do cliente. Nulo = não existe.
create or replace function public.conta_da_mesa(p_slug text, p_token text) returns jsonb
language sql stable security definer set search_path = public, privado as $$
  select jsonb_build_object('mesa', c.numero, 'nome', c.nome, 'status', c.status,
    'total_centavos', coalesce((select sum(total_centavos) from pedidos where comanda_id = c.id and status <> 'cancelado'), 0),
    'a_pagar_centavos', coalesce((select sum(total_centavos) from pedidos where comanda_id = c.id and status <> 'cancelado' and pago_em is null), 0),
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'numero', p.numero, 'criado_em', p.criado_em, 'status', p.status,
        'aceito', p.aceito, 'pago', p.pago_em is not null, 'pagamento', p.pagamento, 'total_centavos', p.total_centavos,
        'itens', (select jsonb_agg(jsonb_build_object('nome', i->'nome', 'quantidade', i->'quantidade', 'variacao', i->'variacao',
                    'opcoes', i->'opcoes', 'observacao', i->'observacao', 'total_centavos', i->'total_centavos')) from jsonb_array_elements(p.itens) i))
        order by p.criado_em desc) from pedidos p where p.comanda_id = c.id), '[]'))
  from negocios n cross join lateral comanda_do_token(n.id, p_token) c
  where n.slug = p_slug and c.id is not null;
$$;

revoke execute on function public.mesa_do_qr(text, int, text), public.pedir_na_mesa(text, jsonb), public.conta_da_mesa(text, text) from public;
grant execute on function public.mesa_do_qr(text, int, text), public.pedir_na_mesa(text, jsonb), public.conta_da_mesa(text, text) to anon, authenticated;

-- ---------------------------------------------------------------- faturamento
-- Igual a 0010, com a mesa: o pedido da mesa só é venda depois de pago, e as contas abertas aparecem à parte.
create or replace function public.faturamento_pedidos(p_negocio uuid, p_inicio date, p_fim date, p_agrupar text default 'dia')
returns jsonb language plpgsql stable security definer set search_path = public, privado as $$
declare
  v_fuso text; v_ini timestamptz; v_fim timestamptz; v_ini_ant timestamptz; v_dias int; v_n int; r jsonb;
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if p_fim < p_inicio or p_fim - p_inicio > 400 or p_agrupar not in ('hora', 'dia', 'semana', 'mes') then
    raise exception 'PERIODO_INVALIDO';
  end if;
  select fuso into v_fuso from negocios where id = p_negocio;
  v_dias := p_fim - p_inicio + 1;
  v_ini := p_inicio::timestamp at time zone v_fuso;
  v_fim := (p_fim + 1)::timestamp at time zone v_fuso;
  v_ini_ant := v_ini - make_interval(days => v_dias);
  v_n := case p_agrupar when 'hora' then 24 when 'dia' then v_dias when 'semana' then ceil(v_dias / 7.0)::int
         else (extract(year from age(date_trunc('month', p_fim), date_trunc('month', p_inicio))) * 12
               + extract(month from age(date_trunc('month', p_fim), date_trunc('month', p_inicio))))::int + 1 end;

  with cl as (
    select p.*, regexp_replace(p.cliente_tel, '\D', '', 'g') as tel,
           p.criado_em >= v_ini as atual,
           p.status <> 'cancelado' and p.aceito and (p.entrega <> 'mesa' or p.pago_em is not null) as vale, (p.criado_em at time zone v_fuso) as local_ts
    from pedidos p
    where p.negocio_id = p_negocio and p.criado_em >= v_ini_ant and p.criado_em < v_fim
  ),
  idx as (
    select cl.*,
      case p_agrupar
        when 'hora' then extract(hour from local_ts)::int
        when 'dia' then (local_ts::date - (case when atual then p_inicio else p_inicio - v_dias end))
        when 'semana' then (local_ts::date - (case when atual then p_inicio else p_inicio - v_dias end)) / 7
        else ((extract(year from local_ts) * 12 + extract(month from local_ts))
              - (extract(year from (case when atual then p_inicio else p_inicio - v_dias end)) * 12
                 + extract(month from (case when atual then p_inicio else p_inicio - v_dias end))))::int
      end as i
    from cl
  ),
  venda as (select * from idx where vale and atual)
  select jsonb_build_object(
    'resumo', jsonb_build_object(
      'faturado', coalesce((select sum(total_centavos) from venda), 0),
      'faturado_anterior', coalesce((select sum(total_centavos) from idx where vale and not atual), 0),
      'pedidos', (select count(*) from venda),
      'pedidos_anterior', (select count(*) from idx where vale and not atual),
      'produtos_centavos', coalesce((select sum(subtotal_centavos) from venda), 0),
      'taxas_centavos', coalesce((select sum(taxa_centavos) from venda), 0),
      'itens', coalesce((select sum((e->>'quantidade')::int) from venda, jsonb_array_elements(venda.itens) e), 0),
      'em_andamento', (select count(*) from venda where status <> 'concluido'),
      'em_andamento_centavos', coalesce((select sum(total_centavos) from venda where status <> 'concluido'), 0),
      'cancelados', (select count(*) from idx where status = 'cancelado' and atual),
      'cancelados_centavos', coalesce((select sum(total_centavos) from idx where status = 'cancelado' and atual), 0),
      'entregas', (select count(*) from venda where entrega = 'entrega'),
      'retiradas', (select count(*) from venda where entrega = 'retirada'),
      'mesas', (select count(*) from venda where entrega = 'mesa'),
      'comandas_abertas', (select count(*) from comandas where negocio_id = p_negocio and status = 'aberta'),
      'comandas_abertas_centavos', coalesce((select sum(p.total_centavos) from pedidos p join comandas c on c.id = p.comanda_id
          where c.negocio_id = p_negocio and c.status = 'aberta' and p.status <> 'cancelado' and p.aceito and p.pago_em is null), 0),
      'clientes', (select count(distinct tel) from venda where tel <> ''),
      'clientes_voltaram', (select count(distinct v.tel) from venda v where v.tel <> '' and exists (
          select 1 from pedidos p2 where p2.negocio_id = p_negocio and p2.status <> 'cancelado'
            and regexp_replace(p2.cliente_tel, '\D', '', 'g') = v.tel and p2.criado_em < v.criado_em))
    ),
    'serie', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'i', g.i,
        'inicio', case p_agrupar when 'hora' then p_inicio when 'dia' then p_inicio + g.i
                    when 'semana' then p_inicio + g.i * 7
                    else (date_trunc('month', p_inicio) + make_interval(months => g.i))::date end,
        'atual', coalesce((select sum(total_centavos) from idx where vale and atual and idx.i = g.i), 0),
        'anterior', coalesce((select sum(total_centavos) from idx where vale and not atual and idx.i = g.i), 0),
        'atendimentos', (select count(*) from idx where vale and atual and idx.i = g.i)
      ) order by g.i), '[]')
      from generate_series(0, v_n - 1) g(i)
    ),
    'produtos', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'quantidade', q, 'valor', v) order by v desc), '[]') from (
        select e->>'nome' nome, sum((e->>'quantidade')::int) q, sum((e->>'total_centavos')::int) v
        from venda, jsonb_array_elements(venda.itens) e
        group by 1 order by 3 desc limit 8) t
    ),
    'pagamentos', (
      select coalesce(jsonb_agg(jsonb_build_object('forma', pagamento, 'pedidos', n, 'valor', v) order by v desc), '[]') from (
        select pagamento, count(*) n, sum(total_centavos) v from venda group by 1) t
    ),
    'bairros', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', b, 'pedidos', n, 'valor', v) order by n desc, v desc), '[]') from (
        select initcap(lower(trim(bairro))) b, count(*) n, sum(total_centavos) v from venda
        where entrega = 'entrega' and coalesce(trim(bairro), '') <> ''
        group by 1 order by 2 desc, 3 desc limit 6) t
    ),
    'dias_semana', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', d, 'atendimentos', n, 'valor', v) order by d), '[]') from (
        select extract(isodow from local_ts)::int d, count(*) n, sum(total_centavos) v from venda group by 1) t
    ),
    'horas', (
      select coalesce(jsonb_agg(jsonb_build_object('hora', h, 'atendimentos', n) order by h), '[]') from (
        select extract(hour from local_ts)::int h, count(*) n from venda group by 1) t
    )
  ) into r;
  return r;
end $$;
