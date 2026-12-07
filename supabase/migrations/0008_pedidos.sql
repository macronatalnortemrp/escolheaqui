-- 0008_pedidos.sql
-- Página de pedidos (loja e lanchonete):
--   * o pedido guarda o id da variação de cada item, para devolver o estoque se for cancelado;
--   * a retirada pode ser desligada pelo dono (só entrega);
--   * cancelar devolve o estoque, e pedido cancelado não volta (o estoque já foi devolvido).

create or replace function criar_pedido(p_slug text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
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

  v_num := _proximo_numero(n.id, 'pedido');
  insert into pedidos (negocio_id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, taxa_centavos,
                       total_centavos, pagamento, troco_para_centavos, entrega, bairro, endereco, observacao)
  values (n.id, v_num, trim(p_dados->>'cliente_nome'), trim(p_dados->>'cliente_tel'), v_itens, v_sub, v_taxa,
          v_sub + v_taxa, v_pag,
          case when v_pag = 'dinheiro' then (p_dados->>'troco_para_centavos')::int end,
          v_ent, nullif(trim(p_dados->>'bairro'), ''), nullif(trim(p_dados->>'endereco'), ''),
          nullif(trim(p_dados->>'observacao'), ''))
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id, 'numero', v_num, 'negocio', n.nome, 'whatsapp', n.whatsapp, 'endereco_negocio', n.endereco,
    'pix_chave', n.pix_chave, 'itens', v_itens, 'subtotal_centavos', v_sub, 'taxa_centavos', v_taxa,
    'total_centavos', v_sub + v_taxa, 'entrega', v_ent, 'pagamento', v_pag);
end $$;

create or replace function privado.devolver_estoque_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
declare linha jsonb;
begin
  if old.status = 'cancelado' and new.status <> 'cancelado' then
    raise exception 'PEDIDO_CANCELADO' using hint = 'Pedido cancelado não pode ser reaberto: faça um pedido novo';
  end if;
  if new.status = 'cancelado' and old.status <> 'cancelado' then
    for linha in select * from jsonb_array_elements(old.itens) loop
      if linha->>'variacao_id' is not null then
        update variacoes set estoque = estoque + (linha->>'quantidade')::int
        where id = (linha->>'variacao_id')::uuid and negocio_id = old.negocio_id and estoque is not null;
      end if;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function privado.devolver_estoque_pedido() from public, anon, authenticated;

drop trigger if exists pedidos_estoque on pedidos;
create trigger pedidos_estoque before update of status on pedidos
  for each row execute function privado.devolver_estoque_pedido();

create index if not exists pedidos_negocio_status on pedidos (negocio_id, status);
