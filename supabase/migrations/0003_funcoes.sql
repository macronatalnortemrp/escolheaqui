-- 0003_funcoes.sql
-- Funções chamadas pelo site. Pedidos e agendamentos só entram por aqui:
-- o servidor recalcula preços, valida opções e horários. Nunca confiar no total do navegador.

-- ---------------------------------------------------------------------------
-- Próximo número sequencial do negócio
-- ---------------------------------------------------------------------------
create or replace function _proximo_numero(p_negocio uuid, p_tipo text) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if p_tipo = 'pedido' then
    insert into contadores (negocio_id, ultimo_pedido) values (p_negocio, 1)
    on conflict (negocio_id) do update set ultimo_pedido = contadores.ultimo_pedido + 1
    returning ultimo_pedido into v;
  else
    insert into contadores (negocio_id, ultimo_agendamento) values (p_negocio, 1)
    on conflict (negocio_id) do update set ultimo_agendamento = contadores.ultimo_agendamento + 1
    returning ultimo_agendamento into v;
  end if;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Horários livres de um dia para um conjunto de serviços
-- p_profissional nulo = "qualquer um": devolve o primeiro profissional livre de cada horário
-- ---------------------------------------------------------------------------
create or replace function horarios_livres(
  p_negocio uuid, p_data date, p_servicos uuid[], p_profissional uuid default null
) returns table (slot_inicio timestamptz, slot_fim timestamptz, slot_profissional uuid, slot_profissional_nome text)
language plpgsql stable security definer set search_path = public as $$
declare
  n        negocios;
  v_dur    int;
  v_qtd    int;
  v_grade  int;
  v_antec  int;
  v_dias   int;
  v_hoje   date;
begin
  select * into n from negocios where id = p_negocio and status in ('teste', 'ativo');
  if not found then raise exception 'NEGOCIO_INDISPONIVEL'; end if;

  select sum(duracao_min), count(*) into v_dur, v_qtd
  from itens where id = any(p_servicos) and negocio_id = p_negocio and tipo = 'servico' and ativo;
  if v_dur is null or v_qtd <> cardinality(p_servicos) then raise exception 'SERVICO_INVALIDO'; end if;

  v_grade := coalesce((n.regras_agenda->>'grade_min')::int, 15);
  v_antec := coalesce((n.regras_agenda->>'antecedencia_min')::int, 60);
  v_dias  := coalesce((n.regras_agenda->>'dias_a_frente')::int, 30);
  v_hoje  := (now() at time zone n.fuso)::date;
  if p_data < v_hoje or p_data > v_hoje + v_dias then return; end if;

  return query
  with profs as (
    select p.id, p.nome, p.ordem from profissionais p
    where p.negocio_id = p_negocio and p.ativo
      and (p_profissional is null or p.id = p_profissional)
      and (
        not exists (select 1 from profissional_servicos ps where ps.profissional_id = p.id)
        or (select count(*) from profissional_servicos ps
            where ps.profissional_id = p.id and ps.item_id = any(p_servicos)) = cardinality(p_servicos)
      )
  ),
  slots as (
    select pr.id as prof, pr.nome, pr.ordem,
           (ts at time zone n.fuso) as ini,
           ((ts + make_interval(mins => v_dur)) at time zone n.fuso) as fim
    from profs pr
    join expedientes e on e.profissional_id = pr.id and e.dia_semana = extract(dow from p_data)::int
    cross join lateral generate_series(
      p_data + e.inicio,
      p_data + e.fim - make_interval(mins => v_dur),
      make_interval(mins => v_grade)
    ) as ts
    where e.intervalo_inicio is null
       or not (ts < p_data + e.intervalo_fim and ts + make_interval(mins => v_dur) > p_data + e.intervalo_inicio)
  ),
  livres as (
    select s.* from slots s
    where s.ini >= now() + make_interval(mins => v_antec)
      and not exists (
        select 1 from bloqueios b
        where b.negocio_id = p_negocio
          and (b.profissional_id is null or b.profissional_id = s.prof)
          and b.periodo && tstzrange(s.ini, s.fim))
      and not exists (
        select 1 from agendamentos a
        where a.profissional_id = s.prof and a.status in ('pendente', 'confirmado')
          and a.periodo && tstzrange(s.ini, s.fim))
  )
  select distinct on (l.ini) l.ini, l.fim, l.prof, l.nome
  from livres l
  order by l.ini, l.ordem, l.nome;
end $$;

-- ---------------------------------------------------------------------------
-- Criar agendamento (cliente final, sem login)
-- p_dados: { servicos: [uuid], profissional_id: uuid|null, inicio: timestamptz, local, endereco,
--            cor_esmalte, observacao, cliente_nome, cliente_tel }
-- ---------------------------------------------------------------------------
create or replace function criar_agendamento(p_slug text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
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

  v_num := _proximo_numero(n.id, 'agendamento');
  begin
    insert into agendamentos (negocio_id, numero, profissional_id, servicos, periodo, valor_centavos,
                              taxa_deslocamento_centavos, local, endereco, cor_esmalte, observacao,
                              cliente_nome, cliente_tel)
    values (n.id, v_num, v_prof, v_snap, tstzrange(v_inicio, v_fim), v_valor + v_taxa, v_taxa, v_local,
            nullif(trim(p_dados->>'endereco'), ''), nullif(trim(p_dados->>'cor_esmalte'), ''),
            nullif(trim(p_dados->>'observacao'), ''), trim(p_dados->>'cliente_nome'), trim(p_dados->>'cliente_tel'))
    returning id into v_id;
  exception when exclusion_violation then
    -- Dois clientes clicaram no mesmo horário ao mesmo tempo: o banco barrou o segundo
    raise exception 'HORARIO_INDISPONIVEL';
  end;

  return jsonb_build_object(
    'id', v_id, 'numero', v_num, 'negocio', n.nome, 'whatsapp', n.whatsapp, 'fuso', n.fuso, 'endereco_negocio', n.endereco,
    'profissional', v_prof_nm, 'servicos', v_snap, 'inicio', v_inicio, 'fim', v_fim,
    'valor_centavos', v_valor + v_taxa, 'taxa_deslocamento_centavos', v_taxa, 'local', v_local);
end $$;

-- ---------------------------------------------------------------------------
-- Criar pedido (cliente final, sem login)
-- p_dados: { itens: [{ item_id, variacao_id?, quantidade, opcoes: [uuid], observacao? }],
--            entrega: 'retirada'|'entrega', bairro?, endereco?, pagamento, troco_para_centavos?,
--            observacao?, cliente_nome, cliente_tel }
-- Qualquer preço enviado pelo navegador é ignorado.
-- ---------------------------------------------------------------------------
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
      'item_id', it.id, 'nome', it.nome, 'quantidade', v_qtd,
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
  elsif v_ent <> 'retirada' then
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

-- ---------------------------------------------------------------------------
-- Criar negócio a partir do molde do segmento (só o admin da plataforma)
-- ---------------------------------------------------------------------------
create or replace function _criar_negocio(
  p_nome text, p_slug text, p_whatsapp text, p_segmento text,
  p_status text default 'teste', p_vence_em date default current_date + 14
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s      segmentos;
  v_id   uuid;
  v_cat  uuid;
  c      jsonb;
  i      jsonb;
  ord    int := 0;
  v_tok  text;
begin
  select * into s from segmentos where id = p_segmento;
  if not found then raise exception 'SEGMENTO_INVALIDO'; end if;

  insert into negocios (nome, slug, whatsapp, segmento_id, tema, modulos, recursos, status, vence_em)
  values (p_nome, p_slug, '55' || regexp_replace(regexp_replace(p_whatsapp, '\D', '', 'g'), '^55', ''),
          s.id, s.tema, s.modulos, s.recursos, p_status, p_vence_em)
  returning id into v_id;
  insert into contadores (negocio_id) values (v_id);

  for c in select * from jsonb_array_elements(s.itens_modelo) loop
    insert into categorias (negocio_id, nome, ordem) values (v_id, c->>'categoria', ord) returning id into v_cat;
    ord := ord + 1;
    for i in select * from jsonb_array_elements(c->'itens') loop
      insert into itens (negocio_id, categoria_id, tipo, nome, preco_centavos, duracao_min, ordem)
      values (v_id, v_cat, case when 'agendamento' = any(s.modulos) then 'servico' else 'produto' end,
              i->>'nome', (i->>'preco_centavos')::int, (i->>'duracao_min')::int, ord);
      ord := ord + 1;
    end loop;
  end loop;

  insert into convites (negocio_id) values (v_id) returning token into v_tok;
  return jsonb_build_object('negocio_id', v_id, 'convite', v_tok);
end $$;

create or replace function criar_negocio(
  p_nome text, p_slug text, p_whatsapp text, p_segmento text,
  p_status text default 'teste', p_vence_em date default current_date + 14
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() then raise exception 'SO_ADMIN'; end if;
  return _criar_negocio(p_nome, p_slug, p_whatsapp, p_segmento, p_status, p_vence_em);
end $$;

-- ---------------------------------------------------------------------------
-- O dono aceita o convite depois de criar a conta (precisa estar logado)
-- ---------------------------------------------------------------------------
create or replace function aceitar_convite(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cv convites;
begin
  if auth.uid() is null then raise exception 'LOGIN_NECESSARIO'; end if;
  select * into cv from convites where token = p_token for update;
  if not found or cv.usado_em is not null or cv.expira_em < now() then raise exception 'CONVITE_INVALIDO'; end if;
  insert into membros (negocio_id, usuario_id, papel) values (cv.negocio_id, auth.uid(), 'dono') on conflict do nothing;
  update convites set usado_em = now() where id = cv.id;
  return cv.negocio_id;
end $$;

-- ---------------------------------------------------------------------------
-- Quem pode chamar o quê
-- ---------------------------------------------------------------------------
-- No Supabase as funções novas já nascem liberadas para anon e authenticated: por isso o revoke explícito
revoke execute on function _proximo_numero(uuid, text) from public, anon, authenticated;
revoke execute on function _criar_negocio(text, text, text, text, text, date) from public, anon, authenticated;
revoke execute on function horarios_livres(uuid, date, uuid[], uuid) from public;
revoke execute on function criar_agendamento(text, jsonb) from public;
revoke execute on function criar_pedido(text, jsonb) from public;
revoke execute on function criar_negocio(text, text, text, text, text, date) from public, anon;
revoke execute on function aceitar_convite(text) from public, anon;

grant execute on function horarios_livres(uuid, date, uuid[], uuid) to anon, authenticated;
grant execute on function criar_agendamento(text, jsonb) to anon, authenticated;
grant execute on function criar_pedido(text, jsonb) to anon, authenticated;
grant execute on function criar_negocio(text, text, text, text, text, date) to authenticated;
grant execute on function aceitar_convite(text) to authenticated;
