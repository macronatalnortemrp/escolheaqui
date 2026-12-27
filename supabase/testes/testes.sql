-- Testes do banco. Rodados por scripts/testar-banco.sh num Postgres local descartável.
\set ON_ERROR_STOP 1
\set QUIET 1

create schema testes;
grant usage on schema testes to anon, authenticated, service_role;

create function testes.espera_erro(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FALHOU: esperava erro % em: %', p_msg, p_sql;
exception when others then
  if sqlerrm like 'FALHOU:%' then raise; end if;
  if position(p_msg in sqlerrm) = 0 then
    raise exception 'FALHOU: esperava "%" mas veio "%" em: %', p_msg, sqlerrm, p_sql;
  end if;
end $$;
create function testes.confere(p_ok boolean, p_desc text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FALHOU: %', p_desc; end if;
  raise notice 'ok: %', p_desc;
end $$;
grant execute on all functions in schema testes to anon, authenticated;

-- ---------------------------------------------------------------- preparação
insert into admins_plataforma values ('00000000-0000-0000-0000-00000000000a');
create table testes.ids (chave text primary key, valor text);
grant select on testes.ids to anon, authenticated;
grant insert on testes.ids to authenticated;

do $$
declare r jsonb; v_neg uuid; v_ana uuid; v_carla uuid; d int; v_item uuid; v_g1 uuid; v_g2 uuid; v_var uuid;
begin
  -- Manicure
  r := _criar_negocio('Studio Íris', 'studio-iris', '(84) 96666-3333', 'manicure');
  v_neg := (r->>'negocio_id')::uuid;
  insert into testes.ids values ('mani', v_neg), ('convite', r->>'convite');
  update negocios set fuso = 'America/Fortaleza', regras_agenda = '{"grade_min": 30, "antecedencia_min": 0, "dias_a_frente": 30}' where id = v_neg;
  insert into profissionais (negocio_id, nome, ordem) values (v_neg, 'Ana', 0) returning id into v_ana;
  insert into profissionais (negocio_id, nome, ordem) values (v_neg, 'Carla', 1) returning id into v_carla;
  insert into testes.ids values ('ana', v_ana), ('carla', v_carla);
  for d in 0..6 loop
    insert into expedientes (negocio_id, profissional_id, dia_semana, inicio, fim, intervalo_inicio, intervalo_fim)
    values (v_neg, v_ana, d, '09:00', '18:00', '12:00', '13:00'),
           (v_neg, v_carla, d, '09:00', '18:00', '12:00', '13:00');
  end loop;

  -- Lanchonete com opções e uma loja com estoque
  r := _criar_negocio('Chapa Quente', 'chapa-quente', '84999990000', 'comida', 'ativo');
  v_neg := (r->>'negocio_id')::uuid;
  insert into testes.ids values ('comida', v_neg);
  update negocios set entrega = '{"retirada": true, "entrega": true, "taxa_padrao_centavos": 800, "taxas": [{"bairro": "Centro", "taxa_centavos": 500}]}' where id = v_neg;
  insert into itens (negocio_id, tipo, nome, preco_centavos) values (v_neg, 'produto', 'Smash da Chapa', 2800) returning id into v_item;
  insert into grupos_opcoes (negocio_id, item_id, nome, obrigatorio, min, max, ordem) values (v_neg, v_item, 'Ponto', true, 1, 1, 0) returning id into v_g1;
  insert into grupos_opcoes (negocio_id, item_id, nome, min, max, ordem) values (v_neg, v_item, 'Adicionais', 0, 3, 1) returning id into v_g2;
  insert into opcoes (negocio_id, grupo_id, nome, ordem) values (v_neg, v_g1, 'Ao ponto', 0), (v_neg, v_g1, 'Bem passado', 1);
  insert into opcoes (negocio_id, grupo_id, nome, preco_extra_centavos, ordem) values (v_neg, v_g2, 'Bacon', 400, 0), (v_neg, v_g2, 'Ovo', 200, 1);
  insert into testes.ids values ('smash', v_item);

  r := _criar_negocio('Bella Moda', 'bella-moda', '84988887777', 'moda', 'ativo');
  v_neg := (r->>'negocio_id')::uuid;
  insert into itens (negocio_id, tipo, nome, preco_centavos, preco_promo_centavos) values (v_neg, 'produto', 'Vestido midi', 8990, 7990) returning id into v_item;
  insert into variacoes (negocio_id, item_id, cor, tamanho, estoque) values (v_neg, v_item, 'Preto', 'M', 1) returning id into v_var;
  insert into testes.ids values ('vestido', v_item), ('var_preto_m', v_var);
end $$;

-- Serviço "Mão" (40 min) e "Pé" (50 min) da manicure
insert into testes.ids select 'mao', id from itens where nome = 'Mão';
insert into testes.ids select 'pe', id from itens where nome = 'Pé';
insert into testes.ids values ('amanha', ((now() at time zone 'America/Fortaleza')::date + 1)::text);

-- ---------------------------------------------------------------- visitante (anon)
set role anon;

select testes.confere((select count(*) from negocios) = 3, 'visitante vê os negócios no ar');
select testes.confere((select count(*) from pedidos) = 0, 'visitante não vê pedidos');
select testes.confere((select count(*) from convites) = 0, 'visitante não vê convites');
select testes.espera_erro($$insert into pedidos (negocio_id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, total_centavos, pagamento, entrega)
  select id, 99, 'x', 'x', '[]', 1, 1, 'pix', 'retirada' from negocios limit 1$$, 'row-level security');
select testes.espera_erro($$select criar_negocio('X', 'xyz-abc', '84999990000', 'moda')$$, 'permission denied');

-- Horários livres de amanhã para "Mão" (40 min), grade de 30 min, almoço 12h às 13h
select testes.confere(
  (select count(*) from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'),
     (select valor::date from testes.ids where chave = 'amanha'),
     array[(select valor::uuid from testes.ids where chave = 'mao')])) > 10,
  'há horários livres amanhã');
select testes.confere(
  not exists (select 1 from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'),
     (select valor::date from testes.ids where chave = 'amanha'),
     array[(select valor::uuid from testes.ids where chave = 'mao')]) h
   where (h.slot_inicio at time zone 'America/Fortaleza')::time < '13:00'
     and (h.slot_fim at time zone 'America/Fortaleza')::time > '12:00'),
  'nenhum horário cai no almoço');
select testes.confere(
  (select max((h.slot_fim at time zone 'America/Fortaleza')::time) from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'),
     (select valor::date from testes.ids where chave = 'amanha'),
     array[(select valor::uuid from testes.ids where chave = 'mao')]) h) <= '18:00',
  'nenhum horário passa do fim do expediente');

-- Agendar amanhã 10:00 com Ana, mão, em casa
select testes.confere(
  (select (criar_agendamento('studio-iris', jsonb_build_object(
     'servicos', jsonb_build_array((select valor from testes.ids where chave = 'mao')),
     'profissional_id', (select valor from testes.ids where chave = 'ana'),
     'inicio', ((select valor from testes.ids where chave = 'amanha') || ' 10:00')::timestamp at time zone 'America/Fortaleza',
     'local', 'domicilio', 'endereco', 'Rua das Acácias, 210', 'cor_esmalte', 'Nude',
     'cliente_nome', 'Juliana', 'cliente_tel', '(84) 97777-2222'))->>'valor_centavos')::int = 4000),
  'agendamento criado com taxa de domicílio somada (25 + 15)');

select testes.espera_erro($$select criar_agendamento('studio-iris', jsonb_build_object(
     'servicos', jsonb_build_array((select valor from testes.ids where chave = 'mao')),
     'profissional_id', (select valor from testes.ids where chave = 'ana'),
     'inicio', ((select valor from testes.ids where chave = 'amanha') || ' 10:00')::timestamp at time zone 'America/Fortaleza',
     'cliente_nome', 'Outra', 'cliente_tel', '84911112222'))$$, 'HORARIO_INDISPONIVEL');

select testes.espera_erro($$select criar_agendamento('studio-iris', jsonb_build_object(
     'servicos', jsonb_build_array((select valor from testes.ids where chave = 'pe')),
     'profissional_id', (select valor from testes.ids where chave = 'ana'),
     'inicio', ((select valor from testes.ids where chave = 'amanha') || ' 09:30')::timestamp at time zone 'America/Fortaleza',
     'cliente_nome', 'Outra', 'cliente_tel', '84911112222'))$$, 'HORARIO_INDISPONIVEL');

-- "Qualquer uma" no mesmo horário cai para a Carla
select testes.confere(
  (select criar_agendamento('studio-iris', jsonb_build_object(
     'servicos', jsonb_build_array((select valor from testes.ids where chave = 'mao')),
     'inicio', ((select valor from testes.ids where chave = 'amanha') || ' 10:00')::timestamp at time zone 'America/Fortaleza',
     'cliente_nome', 'Bruna', 'cliente_tel', '84933334444'))->>'profissional') = 'Carla',
  '"qualquer uma" escolhe a profissional livre');

select testes.espera_erro($$select criar_agendamento('studio-iris', jsonb_build_object(
     'servicos', jsonb_build_array((select valor from testes.ids where chave = 'mao')),
     'inicio', ((select valor from testes.ids where chave = 'amanha') || ' 12:30')::timestamp at time zone 'America/Fortaleza',
     'cliente_nome', 'Lia', 'cliente_tel', '84933334444'))$$, 'HORARIO_INDISPONIVEL');

-- Pedido: preço recalculado no servidor, opção obrigatória, taxa por bairro
select testes.espera_erro($$select criar_pedido('chapa-quente', jsonb_build_object(
     'itens', jsonb_build_array(jsonb_build_object('item_id', (select valor from testes.ids where chave = 'smash'), 'quantidade', 1)),
     'pagamento', 'pix', 'cliente_nome', 'João', 'cliente_tel', '84988887777'))$$, 'OPCAO_OBRIGATORIA');

select testes.confere(
  (select (criar_pedido('chapa-quente', jsonb_build_object(
     'itens', jsonb_build_array(jsonb_build_object(
        'item_id', (select valor from testes.ids where chave = 'smash'), 'quantidade', 2, 'preco_centavos', 1,
        'opcoes', (select jsonb_agg(id) from opcoes where nome in ('Ao ponto', 'Bacon')), 'observacao', 'sem cebola')),
     'entrega', 'entrega', 'bairro', 'Centro', 'endereco', 'Rua dos Coqueiros, 45',
     'pagamento', 'dinheiro', 'troco_para_centavos', 10000,
     'cliente_nome', 'João', 'cliente_tel', '84988887777'))->>'total_centavos')::int = 2 * (2800 + 400) + 500),
  'pedido ignora preço do navegador e soma adicional e taxa do bairro');

select testes.espera_erro($$select criar_pedido('bella-moda', jsonb_build_object(
     'itens', jsonb_build_array(jsonb_build_object('item_id', (select valor from testes.ids where chave = 'vestido'),
        'variacao_id', (select valor from testes.ids where chave = 'var_preto_m'), 'quantidade', 2)),
     'pagamento', 'pix', 'cliente_nome', 'Maria', 'cliente_tel', '84988887777'))$$, 'SEM_ESTOQUE');

select testes.confere(
  (select (criar_pedido('bella-moda', jsonb_build_object(
     'itens', jsonb_build_array(jsonb_build_object('item_id', (select valor from testes.ids where chave = 'vestido'),
        'variacao_id', (select valor from testes.ids where chave = 'var_preto_m'), 'quantidade', 1)),
     'pagamento', 'pix', 'cliente_nome', 'Maria', 'cliente_tel', '84988887777'))->>'total_centavos')::int = 7990),
  'pedido de moda usa o preço promocional');

reset role;
select testes.confere((select estoque from variacoes where id = (select valor::uuid from testes.ids where chave = 'var_preto_m')) = 0,
  'estoque baixou para zero');
select testes.confere((select itens->0->>'variacao_id' from pedidos where cliente_nome = 'Maria') = (select valor from testes.ids where chave = 'var_preto_m'),
  'pedido guarda a variação de cada item');

-- Cancelar devolve o estoque; pedido cancelado não volta
update pedidos set status = 'separando' where cliente_nome = 'Maria';
select testes.confere((select estoque from variacoes where id = (select valor::uuid from testes.ids where chave = 'var_preto_m')) = 0,
  'mudar o andamento não mexe no estoque');
update pedidos set status = 'cancelado' where cliente_nome = 'Maria';
select testes.confere((select estoque from variacoes where id = (select valor::uuid from testes.ids where chave = 'var_preto_m')) = 1,
  'cancelar o pedido devolve o estoque');
select testes.espera_erro($$update pedidos set status = 'novo' where cliente_nome = 'Maria'$$, 'PEDIDO_CANCELADO');

-- Dono que só entrega: retirada recusada
update negocios set entrega = entrega || '{"retirada": false}' where slug = 'chapa-quente';
set role anon;
select testes.espera_erro($$select criar_pedido('chapa-quente', jsonb_build_object(
     'itens', jsonb_build_array(jsonb_build_object('item_id', (select valor from testes.ids where chave = 'smash'), 'quantidade', 1,
        'opcoes', (select jsonb_agg(id) from opcoes where nome = 'Ao ponto'))),
     'entrega', 'retirada', 'pagamento', 'pix', 'cliente_nome', 'João', 'cliente_tel', '84988887777'))$$, 'RETIRADA_INDISPONIVEL');
reset role;
update negocios set entrega = entrega || '{"retirada": true}' where slug = 'chapa-quente';

-- Faturamento dos pedidos: cancelado fica de fora; em andamento conta como venda e aparece à parte
insert into pedidos (negocio_id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, taxa_centavos, total_centavos,
                     pagamento, entrega, bairro, status, criado_em)
select (select id from negocios where slug = 'chapa-quente'), num, cliente, tel,
       jsonb_build_array(jsonb_build_object('nome', produto, 'quantidade', qtd, 'total_centavos', sub)),
       sub, taxa, sub + taxa, pag, ent, bairro, st, now() - make_interval(days => d)
from (values (901, 'João', '(84) 98888-7777', 'Suco', 2, 3000, 0, 'pix', 'retirada', null, 'concluido', 2),
             (902, 'Ana', '84977776666', 'Suco', 1, 4000, 500, 'cartao', 'entrega', ' centro', 'concluido', 1),
             (903, 'Bia', '84966665555', 'Suco', 1, 2000, 0, 'pix', 'retirada', null, 'cancelado', 1),
             (904, 'Caio', '84955554444', 'Suco', 1, 1000, 0, 'pix', 'retirada', null, 'concluido', 10))
     t(num, cliente, tel, produto, qtd, sub, taxa, pag, ent, bairro, st, d);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
create temp table fatp as select faturamento_pedidos((select id from negocios where slug = 'chapa-quente'),
  (now() at time zone 'America/Fortaleza')::date - 6, (now() at time zone 'America/Fortaleza')::date, 'dia') as f;
select set_config('request.jwt.claim.sub', '', false);
select testes.confere((select (f->'resumo'->>'faturado')::int from fatp) = 6900 + 3000 + 4500, 'pedidos: faturado soma os não cancelados');
select testes.confere((select (f->'resumo'->>'pedidos')::int from fatp) = 3, 'pedidos: conta 3 vendas');
select testes.confere((select (f->'resumo'->>'faturado_anterior')::int from fatp) = 1000, 'pedidos: compara com a semana anterior');
select testes.confere((select (f->'resumo'->>'em_andamento')::int from fatp) = 1 and (select (f->'resumo'->>'em_andamento_centavos')::int from fatp) = 6900,
  'pedidos: o que ainda não foi entregue aparece em andamento');
select testes.confere((select (f->'resumo'->>'cancelados_centavos')::int from fatp) = 2000, 'pedidos: cancelado fica de fora');
select testes.confere((select (f->'resumo'->>'taxas_centavos')::int from fatp) = 1000, 'pedidos: soma as taxas de entrega');
select testes.confere((select (f->'resumo'->>'clientes_voltaram')::int from fatp) = 1, 'pedidos: cliente que voltou é reconhecido pelo telefone');
select testes.confere((select f->'bairros'->0->>'nome' from fatp) = 'Centro' and (select (f->'bairros'->0->>'pedidos')::int from fatp) = 2,
  'pedidos: bairro escrito de jeitos diferentes conta junto');
select testes.confere((select f->'produtos'->0->>'nome' from fatp) = 'Suco' and (select (f->'produtos'->0->>'quantidade')::int from fatp) = 3,
  'pedidos: produto mais vendido primeiro');
select testes.confere((select (select sum((x->>'atual')::int) from jsonb_array_elements(f->'serie') x) from fatp) = 14400, 'pedidos: série soma o faturado');
select testes.confere((select jsonb_array_length(f->'pagamentos') from fatp) = 3, 'pedidos: separa por forma de pagamento');

-- A trava do banco funciona mesmo sem passar pela função
select testes.espera_erro($$insert into agendamentos (negocio_id, numero, profissional_id, servicos, periodo, valor_centavos, cliente_nome, cliente_tel)
  values ((select valor::uuid from testes.ids where chave = 'mani'), 999, (select valor::uuid from testes.ids where chave = 'ana'), '[]',
          tstzrange(((select valor from testes.ids where chave = 'amanha') || ' 10:20')::timestamp at time zone 'America/Fortaleza',
                    ((select valor from testes.ids where chave = 'amanha') || ' 10:50')::timestamp at time zone 'America/Fortaleza'),
          0, 'x', 'x')$$, 'agendamento_sem_conflito');

-- ---------------------------------------------------------------- dono da manicure
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select testes.confere(aceitar_convite((select valor from testes.ids where chave = 'convite')) = (select valor::uuid from testes.ids where chave = 'mani'),
  'dono aceita o convite');
select testes.espera_erro($$select aceitar_convite((select valor from testes.ids where chave = 'convite'))$$, 'CONVITE_INVALIDO');
select testes.confere((select count(*) from agendamentos) = 2, 'dono vê os 2 agendamentos dele');

-- Quais serviços cada profissional faz: Carla só faz pé
reset role;
insert into testes.ids values ('dia5', ((now() at time zone 'America/Fortaleza')::date + 5)::text), ('dia6', ((now() at time zone 'America/Fortaleza')::date + 6)::text);
set role authenticated;
insert into profissional_servicos (profissional_id, item_id, negocio_id)
  values ((select valor::uuid from testes.ids where chave = 'carla'), (select valor::uuid from testes.ids where chave = 'pe'), (select valor::uuid from testes.ids where chave = 'mani'));
select testes.confere((select count(*) from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'), (select valor::date from testes.ids where chave = 'dia5'),
  array[(select valor::uuid from testes.ids where chave = 'mao')], (select valor::uuid from testes.ids where chave = 'carla'))) = 0, 'quem não faz o serviço não tem horário');
select testes.confere((select count(*) from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'), (select valor::date from testes.ids where chave = 'dia5'),
  array[(select valor::uuid from testes.ids where chave = 'pe')], (select valor::uuid from testes.ids where chave = 'carla'))) > 0, 'quem faz o serviço continua com horário');
select testes.confere((select bool_and(slot_profissional = (select valor::uuid from testes.ids where chave = 'ana'))
  from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'), (select valor::date from testes.ids where chave = 'dia5'),
  array[(select valor::uuid from testes.ids where chave = 'mao')])), '"qualquer uma" só oferece quem faz o serviço');

-- Folga de algumas horas, no fuso do negócio
select testes.confere((select (criar_bloqueio((select valor::uuid from testes.ids where chave = 'mani'), (select valor::uuid from testes.ids where chave = 'ana'),
  (select valor::date from testes.ids where chave = 'dia5'), (select valor::date from testes.ids where chave = 'dia5'), '09:00', '12:00', 'Consulta')->>'conflitos')::int) = 0,
  'dono marca folga de algumas horas');
select testes.confere((select to_char(min(slot_inicio) at time zone 'America/Fortaleza', 'HH24:MI')
  from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'), (select valor::date from testes.ids where chave = 'dia5'),
  array[(select valor::uuid from testes.ids where chave = 'mao')])) = '13:00', 'folga das 9h às 12h (no fuso do negócio) tira esses horários');
select testes.confere((select (criar_bloqueio((select valor::uuid from testes.ids where chave = 'mani'), (select valor::uuid from testes.ids where chave = 'ana'),
  (select valor::date from testes.ids where chave = 'amanha'), (select valor::date from testes.ids where chave = 'amanha'), '10:00', '11:00')->>'conflitos')::int) = 1,
  'folga avisa quantos horários já estavam marcados');
delete from bloqueios where motivo is null and profissional_id = (select valor::uuid from testes.ids where chave = 'ana');
select testes.espera_erro($$select criar_bloqueio((select valor::uuid from testes.ids where chave = 'mani'), null,
  current_date, current_date, '12:00', '10:00')$$, 'PERIODO_INVALIDO');
select testes.espera_erro($$select criar_bloqueio((select valor::uuid from testes.ids where chave = 'mani'), gen_random_uuid(), current_date, current_date)$$, 'PROFISSIONAL_INVALIDO');

-- Feriado do negócio todo: o dia aparece fechado na página
select criar_bloqueio((select valor::uuid from testes.ids where chave = 'mani'), null,
  (select valor::date from testes.ids where chave = 'dia6'), (select valor::date from testes.ids where chave = 'dia6'), null, null, 'Feriado');
select testes.confere((select count(*) from horarios_livres((select valor::uuid from testes.ids where chave = 'mani'), (select valor::date from testes.ids where chave = 'dia6'),
  array[(select valor::uuid from testes.ids where chave = 'pe')])) = 0, 'feriado tira todos os horários do dia');
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select (select valor::date from testes.ids where chave = 'dia6') = any(dias_fechados((select valor::uuid from testes.ids where chave = 'mani'),
  (now() at time zone 'America/Fortaleza')::date, (now() at time zone 'America/Fortaleza')::date + 10))), 'visitante vê o feriado como dia fechado');
select testes.confere(not (select (select valor::date from testes.ids where chave = 'dia5') = any(dias_fechados((select valor::uuid from testes.ids where chave = 'mani'),
  (now() at time zone 'America/Fortaleza')::date, (now() at time zone 'America/Fortaleza')::date + 10))), 'folga de algumas horas não fecha o dia');
select testes.confere((select count(*) from bloqueios) = 0, 'visitante não lê as folgas (o motivo é só do dono)');
select whatsapp_suporte();
select testes.confere(true, 'visitante consulta o WhatsApp de suporte');
reset role;
delete from profissional_servicos;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
select testes.confere((select count(*) from pedidos) = 0, 'dono da manicure não vê pedidos da lanchonete');
update negocios set aparencia = '{"cor": "lavanda"}' where slug = 'studio-iris';
select testes.confere((select aparencia->>'cor' from negocios where slug = 'studio-iris') = 'lavanda', 'dono muda a aparência');
select testes.espera_erro($$update negocios set status = 'ativo' where slug = 'studio-iris'$$, 'CAMPO_SO_ADMIN');
update negocios set nome = 'Invadido' where slug = 'chapa-quente';
select testes.confere((select count(*) from negocios where nome = 'Invadido') = 0, 'dono não altera negócio de outro');
update agendamentos set status = 'confirmado' where cliente_nome = 'Juliana';
select testes.espera_erro($$update negocios set slug = 'studio-iris-natal' where slug = 'studio-iris'$$, 'CAMPO_SO_ADMIN');
update negocios set mensagens = '{"confirmacao": "Oi {cliente}"}' where slug = 'studio-iris';
select testes.confere((select mensagens->>'confirmacao' from negocios where slug = 'studio-iris') = 'Oi {cliente}', 'dono personaliza a mensagem');
insert into storage.objects (bucket_id, name) values ('midia', (select valor from testes.ids where chave = 'mani') || '/logo-1.webp');
select testes.confere(true, 'dono envia imagem para a pasta do negócio dele');
select testes.espera_erro($$insert into storage.objects (bucket_id, name) values ('midia', (select id::text from negocios where slug = 'chapa-quente') || '/logo.webp')$$, 'row-level security');
select testes.espera_erro($$insert into storage.objects (bucket_id, name) values ('midia', 'qualquer/logo.webp')$$, 'row-level security');
insert into identidades (negocio_id, cor_fundo, fonte_titulo) values ((select valor::uuid from testes.ids where chave = 'mani'), '#F4E1D3', 'pinyon-script')
  on conflict (negocio_id) do update set cor_fundo = excluded.cor_fundo, fonte_titulo = excluded.fonte_titulo;
update identidades set cor_fundo = '#FFFFFF' where negocio_id = (select valor::uuid from testes.ids where chave = 'mani');
update identidades set cor_destaque = '#7A4E2D' where negocio_id = (select valor::uuid from testes.ids where chave = 'mani');
select testes.confere((select count(*) from identidades_historico) = 2, 'cada alteração guarda a versão anterior');
select testes.confere((desfazer_identidade((select valor::uuid from testes.ids where chave = 'mani'))->>'cor_destaque') is null, 'desfazer volta a versão anterior');
select testes.confere((select cor_fundo from identidades where negocio_id = (select valor::uuid from testes.ids where chave = 'mani')) = '#FFFFFF'
  and (select count(*) from identidades_historico) = 1, 'desfazer tira a versão do histórico sem criar outra');
select testes.espera_erro($$update identidades set cor_fundo = 'marrom' where negocio_id = (select valor::uuid from testes.ids where chave = 'mani')$$, 'cor_fundo_check');
select testes.espera_erro($$insert into identidades (negocio_id) values ((select id from negocios where slug = 'chapa-quente'))$$, 'row-level security');
select testes.espera_erro($$select desfazer_identidade((select id from negocios where slug = 'chapa-quente'))$$, 'SEM_PERMISSAO');
update identidades set capa_layout = '{"logo": {"x": 50, "y": 0}}' where negocio_id = (select valor::uuid from testes.ids where chave = 'mani');
update identidades set capa_layout = '{"logo": {"x": 100, "y": 20}}' where negocio_id = (select valor::uuid from testes.ids where chave = 'mani');
select testes.confere((desfazer_identidade((select valor::uuid from testes.ids where chave = 'mani'))->'capa_layout'->'logo'->>'x') = '50', 'desfazer volta a posição da logo');
select testes.espera_erro($$update identidades set capa_layout = '[1, 2]' where negocio_id = (select valor::uuid from testes.ids where chave = 'mani')$$, 'capa_layout_check');
select testes.confere((select count(*) from plataforma_config) = 1, 'dono lê o WhatsApp de suporte');
update plataforma_config set whatsapp_suporte = '5584900000000';
select testes.confere((select whatsapp_suporte from plataforma_config) is null, 'dono não muda o WhatsApp de suporte');
select testes.confere((select status from agendamentos where cliente_nome = 'Juliana') = 'confirmado', 'dono confirma agendamento');

-- Faturamento: passado conta sozinho, falta e cancelado não; avulso entra; valor cobrado substitui o preço
insert into agendamentos (negocio_id, numero, profissional_id, servicos, periodo, valor_centavos, cliente_nome, cliente_tel, status)
select (select valor::uuid from testes.ids where chave = 'mani'), 900 + n, (select valor::uuid from testes.ids where chave = 'ana'),
       jsonb_build_array(jsonb_build_object('nome', nome, 'preco_centavos', preco)),
       tstzrange(now() - make_interval(days => d), now() - make_interval(days => d) + interval '40 minutes'), preco, cliente, tel, st
from (values (1, 3, 'Mão', 2500, 'Paula', '84911110000', 'confirmado'),
             (2, 2, 'Mão e pé', 5000, 'Paula', '(84) 91111-0000', 'pendente'),
             (3, 1, 'Pé', 3000, 'Rita', '84922220000', 'faltou'),
             (4, 1, 'Mão', 2500, 'Sol', '84933330000', 'cancelado')) t(n, d, nome, preco, cliente, tel, st);
update agendamentos set valor_cobrado_centavos = 4500 where numero = 902 and negocio_id = (select valor::uuid from testes.ids where chave = 'mani');
insert into atendimentos_avulsos (negocio_id, quando, descricao, valor_centavos)
  values ((select valor::uuid from testes.ids where chave = 'mani'), now() - interval '1 day', 'Esmaltação', 4000);
create temp table fat as select faturamento((select valor::uuid from testes.ids where chave = 'mani'),
  (now() at time zone 'America/Fortaleza')::date - 6, (now() at time zone 'America/Fortaleza')::date + 1, 'dia') as f;
select testes.confere((select (f->'resumo'->>'faturado')::int from fat) = 11000, 'faturado = 25 + 45 (valor cobrado) + 40 (avulso)');
select testes.confere((select (f->'resumo'->>'atendimentos')::int from fat) = 3, 'conta 3 atendimentos realizados');
select testes.confere((select (f->'resumo'->>'faltas')::int from fat) = 1 and (select (f->'resumo'->>'cancelados')::int from fat) = 1, 'falta e cancelado ficam de fora');
select testes.confere((select (f->'resumo'->>'a_receber')::int from fat) = 6500, 'a receber: horários de amanhã (40 + 25)');
select testes.confere((select (f->'resumo'->>'clientes_voltaram')::int from fat) = 1, 'cliente que voltou é reconhecida pelo telefone');
select testes.confere((select jsonb_array_length(f->'serie') from fat) = 8, 'série com um ponto por dia');
select testes.confere((select (select sum((x->>'atual')::int) from jsonb_array_elements(f->'serie') x) from fat) = 11000, 'série soma o faturado');
select testes.confere((select f->'servicos'->0->>'nome' from fat) = 'Mão e pé', 'serviço que mais faturou primeiro');
select testes.confere((select jsonb_array_length(faturamento((select valor::uuid from testes.ids where chave = 'mani'),
  '2026-01-01', '2026-12-31', 'mes')->'serie')) = 12, 'agrupado por mês dá 12 pontos no ano');

-- ---------------------------------------------------------------- outra pessoa logada
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select testes.confere((select count(*) from agendamentos) = 0, 'outra pessoa logada não vê agendamentos');
select testes.espera_erro($$select criar_negocio('X', 'xyz-abc', '84999990000', 'moda')$$, 'SO_ADMIN');
select testes.espera_erro($$select faturamento((select valor::uuid from testes.ids where chave = 'mani'), current_date - 7, current_date)$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select criar_bloqueio((select valor::uuid from testes.ids where chave = 'mani'), null, current_date, current_date)$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select faturamento_pedidos((select id from negocios where slug = 'chapa-quente'), current_date - 7, current_date)$$, 'SEM_PERMISSAO');
select testes.confere((select count(*) from atendimentos_avulsos) = 0, 'outra pessoa não vê atendimentos avulsos');

-- ---------------------------------------------------------------- admin da plataforma
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select testes.confere((select criar_negocio('Açaí do Porto', 'acai-do-porto', '84955554444', 'comida')->>'convite') is not null,
  'admin cria negócio e recebe o convite');
update negocios set slug = 'studio-iris-natal' where slug = 'studio-iris';
select testes.confere((select count(*) from negocios where slug = 'studio-iris-natal') = 1, 'admin troca o link do negócio');
update plataforma_config set whatsapp_suporte = '5584900000000';
select testes.confere((select whatsapp_suporte from plataforma_config) = '5584900000000', 'admin define o WhatsApp de suporte');
update negocios set status = 'suspenso' where slug = 'acai-do-porto';
select testes.confere((select status from negocios where slug = 'acai-do-porto') = 'suspenso', 'admin suspende negócio');
update negocios set status = 'desativado' where slug = 'bella-moda';
select testes.confere((select desativado_em from negocios where slug = 'bella-moda') is not null, 'admin desativa negócio e guarda a data');

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from negocios where slug = 'acai-do-porto') = 0, 'negócio suspenso sai do ar');
select testes.confere((select count(*) from negocios where slug = 'bella-moda') = 0, 'negócio desativado sai do ar');
select testes.espera_erro($$select criar_pedido('bella-moda', '{}')$$, 'NEGOCIO_INDISPONIVEL');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select testes.confere((select count(*) from itens where negocio_id = (select id from negocios where slug = 'bella-moda')) = 1, 'negócio desativado guarda os dados');
update negocios set nome = 'Bella Moda Natal', desativado_em = null where slug = 'bella-moda';
select testes.confere((select desativado_em from negocios where slug = 'bella-moda') is not null, 'a data só muda junto com a situação');
update negocios set status = 'ativo' where slug = 'bella-moda';
select testes.confere((select desativado_em from negocios where slug = 'bella-moda') is null, 'reativar limpa a data');
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from negocios where slug = 'bella-moda') = 1, 'negócio reativado volta ao ar');
select testes.confere((select cor_fundo from identidades limit 1) = '#FFFFFF', 'visitante lê a identidade do negócio no ar');
select testes.confere((select count(*) from identidades_historico) = 0, 'visitante não vê o histórico');
select testes.espera_erro($$select criar_pedido('acai-do-porto', '{}')$$, 'NEGOCIO_INDISPONIVEL');
reset role;

select testes.espera_erro($$select _criar_negocio('Teste', 'painel', '84999990000', 'moda')$$, 'negocios_slug_reservado');
select testes.espera_erro($$select _criar_negocio('Teste', 'nova-senha', '84999990000', 'moda')$$, 'negocios_slug_reservado');
select testes.confere(true, 'endereço reservado é recusado');

-- ---------------------------------------------------------------- fidelidade (0013)
-- Negócios próprios, para não mexer nos números dos testes acima
do $$
declare v uuid; b uuid; it uuid; i2 uuid; p uuid;
begin
  perform _criar_negocio('Barba Fiel', 'barba-fiel', '84999990000', 'barbearia', 'ativo');
  select id into v from negocios where slug = 'barba-fiel';
  delete from itens where negocio_id = v;
  insert into itens (negocio_id, tipo, nome, preco_centavos, duracao_min) values (v, 'servico', 'Corte F', 4000, 30) returning id into it;
  insert into itens (negocio_id, tipo, nome, preco_centavos, duracao_min) values (v, 'servico', 'Barba F', 3000, 30) returning id into i2;
  insert into profissionais (negocio_id, nome) values (v, 'Rafa') returning id into p;
  insert into expedientes (negocio_id, profissional_id, dia_semana, inicio, fim) select v, p, d, '08:00', '20:00' from generate_series(0, 6) d;
  insert into membros (negocio_id, usuario_id) values (v, '00000000-0000-0000-0000-0000000000f1');
  insert into testes.ids values ('fiel', v), ('f_corte', it), ('f_barba', i2), ('f_rafa', p);
  perform _criar_negocio('Lanche Fiel', 'lanche-fiel', '84999990000', 'comida', 'ativo');
  select id into b from negocios where slug = 'lanche-fiel';
  insert into itens (negocio_id, tipo, nome, preco_centavos) values (b, 'produto', 'X-Fiel', 3000) returning id into it;
  insert into membros (negocio_id, usuario_id) values (b, '00000000-0000-0000-0000-0000000000f2');
  insert into testes.ids values ('lfiel', b), ('l_x', it);
end $$;
create or replace function testes.id(k text) returns uuid language sql stable security definer as $$ select valor::uuid from testes.ids where chave = k $$;
-- Um atendimento já passado hoje ou agora, do jeito que o painel marca
create or replace function testes.atender(p_num int, p_tel text, p_item text, p_status text default 'concluido') returns void language sql security definer as $$
  insert into agendamentos (negocio_id, numero, profissional_id, servicos, periodo, valor_centavos, cliente_nome, cliente_tel, status)
  select testes.id('fiel'), 900 + p_num, testes.id('f_rafa'), jsonb_build_array(jsonb_build_object('id', testes.id(p_item), 'nome', 'S', 'preco_centavos', 4000)),
         tstzrange(now() + make_interval(mins => p_num), now() + make_interval(mins => p_num + 1)), 4000, 'João Silva', p_tel, 'confirmado';
  update agendamentos set status = p_status where numero = 900 + p_num and negocio_id = testes.id('fiel') $$;
create or replace function testes.feitos(p_neg text, p_tel text) returns int language sql stable security definer as $$
  select count(*)::int from carimbos k join cartoes c on c.id = k.cartao_id where c.negocio_id = testes.id(p_neg) and c.tel = p_tel and k.premio_id is null $$;
create or replace function testes.premios(p_neg text, p_tel text) returns int language sql stable security definer as $$
  select count(*)::int from premios p join cartoes c on c.id = p.cartao_id where c.negocio_id = testes.id(p_neg) and c.tel = p_tel and p.usado_em is null $$;
grant usage on schema testes to anon, authenticated, service_role;

select testes.confere(privado.tel_normal('+55 (84) 99999-0000') = '84999990000' and privado.tel_normal('84 9999-0000') = '84999990000'
  and privado.tel_normal('(84) 3222-0000') = '8432220000' and privado.tel_normal('9999') is null, 'telefone escrito de jeitos diferentes vira o mesmo número');

select testes.atender(1, '84999990000', 'f_corte');
select testes.confere((select count(*) from cartoes) = 0, 'sem programa, atendimento não cria cartão');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
set role authenticated;
insert into fidelidades (negocio_id, meta, servicos, premio_tipo, premio_item_id)
  values (testes.id('fiel'), 3, array[testes.id('f_corte')], 'gratis', testes.id('f_corte'));
select testes.confere((select premio_centavos = 4000 and premio_nome = 'Corte F' from fidelidades), 'dono liga o programa e o prêmio copia nome e preço');
select testes.espera_erro($$insert into fidelidades (negocio_id, premio_percentual) values (testes.id('lfiel'), 10)$$, 'row-level security');
select testes.espera_erro($$update fidelidades set premio_item_id = testes.id('l_x')$$, 'ITEM_INVALIDO');
select testes.atender(2, '(84) 99999-0000', 'f_corte');
select testes.atender(3, '84999990000', 'f_barba');
select testes.atender(4, '84999990000', 'f_corte', 'pendente');
select testes.confere(testes.feitos('fiel', '84999990000') = 1, 'só conta serviço do programa e só depois de confirmado');
update agendamentos set status = 'faltou' where numero = 902 and negocio_id = testes.id('fiel');
select testes.confere(testes.feitos('fiel', '84999990000') = 0, 'trocar atendido por faltou tira o carimbo');
update agendamentos set status = 'concluido' where numero = 902 and negocio_id = testes.id('fiel');
update agendamentos set status = 'concluido' where numero = 902 and negocio_id = testes.id('fiel');
select testes.confere(testes.feitos('fiel', '84999990000') = 1, 'confirmar duas vezes conta uma');
insert into atendimentos_avulsos (negocio_id, descricao, valor_centavos, cliente_tel, item_id) values (testes.id('fiel'), 'Corte F', 4000, '84 9999-0000', testes.id('f_corte'));
insert into atendimentos_avulsos (negocio_id, descricao, valor_centavos) values (testes.id('fiel'), 'Corte F', 4000);
select testes.confere(testes.feitos('fiel', '84999990000') = 2, 'avulso com WhatsApp conta; sem WhatsApp, não');
select testes.atender(5, '84999990000', 'f_corte');
select testes.confere(testes.feitos('fiel', '84999990000') = 0 and testes.premios('fiel', '84999990000') = 1, 'na meta, os carimbos viram um prêmio');
update agendamentos set status = 'faltou' where numero = 905 and negocio_id = testes.id('fiel');
select testes.confere(testes.feitos('fiel', '84999990000') = 2 and testes.premios('fiel', '84999990000') = 0, 'desfazer o último atendimento desfaz o prêmio ainda não usado');
update agendamentos set status = 'concluido' where numero = 905 and negocio_id = testes.id('fiel');
select testes.confere((select clientes_fidelidade(testes.id('fiel'), 'joão')->0->'premios'->0->>'centavos') = '4000', 'dono acha o cliente pelo nome e vê o prêmio');
select testes.confere((select jsonb_array_length(clientes_fidelidade(testes.id('fiel'), null, array['(84) 9999-0000', '84911112222']))) = 1, 'agenda acha o cartão pelo telefone');
select testes.espera_erro($$select clientes_fidelidade(testes.id('lfiel'))$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select ajustar_carimbos(testes.id('lfiel'), '84999990000', 'X', 2)$$, 'SEM_PERMISSAO');
delete from premios;
insert into testes.ids select 'premio', id::text from premios;
insert into testes.ids select 'token', token from cartoes;
select testes.confere((select count(*) from testes.ids where chave = 'premio') = 1, 'dono não apaga prêmio direto na tabela');
reset role;
select testes.confere((select count(*) from cartoes) = 1, 'um cartão só por cliente');

select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from fidelidades) = 1 and (select count(*) from cartoes) = 0 and (select count(*) from premios) = 0
  and (select count(*) from carimbos) = 0, 'visitante vê a regra, mas não cartões, carimbos nem prêmios');
select testes.confere(cartao_fidelidade('barba-fiel', 'chute') is null, 'sem o link certo, nada de cartão');
select testes.confere((select c->>'nome' = 'João' and c->>'tel_final' = '0000' and jsonb_array_length(c->'premios') = 1 and c::text not like '%84999990000%'
  from (select cartao_fidelidade('barba-fiel', (select valor from testes.ids where chave = 'token')) c) t), 'com o link, vê o cartão sem o telefone inteiro');
select testes.confere(cartao_fidelidade('lanche-fiel', (select valor from testes.ids where chave = 'token')) is null, 'o link de um negócio não abre em outro');
select testes.espera_erro($$select privado.conferir_premio(gen_random_uuid())$$, 'permission denied');
create or replace function pg_temp.agendar(p_hora int, p_servs text[], p_tel text, p_extra jsonb) returns jsonb language sql as $f$
  select criar_agendamento('barba-fiel', jsonb_build_object('servicos', (select jsonb_agg(testes.id(x)) from unnest(p_servs) x),
    'inicio', ((now() at time zone 'America/Fortaleza')::date + 2 + make_time(p_hora, 0, 0)) at time zone 'America/Fortaleza',
    'cliente_nome', 'João Silva', 'cliente_tel', p_tel) || p_extra) $f$;
select testes.espera_erro($$select pg_temp.agendar(9, '{f_corte}', '84999990000', jsonb_build_object('premio_id', testes.id('premio')))$$, 'PREMIO_INDISPONIVEL');
select testes.espera_erro($$select pg_temp.agendar(9, '{f_corte}', '84911112222', jsonb_build_object('premio_id', testes.id('premio'), 'cartao', (select valor from testes.ids where chave = 'token')))$$, 'PREMIO_OUTRO_TELEFONE');
select testes.confere((select (r->>'valor_centavos')::int = 3000 and (r->>'desconto_centavos')::int = 4000 from (select pg_temp.agendar(9, '{f_corte,f_barba}', '(84) 99999-0000',
  jsonb_build_object('premio_id', testes.id('premio'), 'cartao', (select valor from testes.ids where chave = 'token'))) r) t), 'corte grátis em corte + barba: paga só a barba');
select testes.espera_erro($$select pg_temp.agendar(11, '{f_corte}', '84999990000', jsonb_build_object('premio_id', testes.id('premio'), 'cartao', (select valor from testes.ids where chave = 'token')))$$, 'PREMIO_INDISPONIVEL');
select testes.confere((pg_temp.agendar(11, '{f_corte}', '84999990000', '{}')->>'valor_centavos')::int = 4000, 'sem prêmio, preço cheio');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
set role authenticated;
update agendamentos set status = 'cancelado' where premio_id = testes.id('premio');
select testes.confere(testes.premios('fiel', '84999990000') = 1, 'cancelar o horário devolve o prêmio');
select usar_premio(testes.id('premio'), (select id from agendamentos where negocio_id = testes.id('fiel') and numero = 904));
select testes.confere((select count(*) from agendamentos where negocio_id = testes.id('fiel') and premio_id is not null and status = 'pendente' and valor_centavos = 0) = 1, 'dono aplica o prêmio num horário');
update agendamentos set status = 'concluido' where negocio_id = testes.id('fiel') and premio_id is not null and status = 'pendente';
select testes.confere(testes.feitos('fiel', '84999990000') = 0, 'atendimento pago com prêmio não conta');
select testes.espera_erro($$update agendamentos set status = 'confirmado' where negocio_id = testes.id('fiel') and premio_id is not null and status = 'cancelado'$$, 'PREMIO_JA_USADO');
select testes.espera_erro($$select usar_premio(testes.id('premio'))$$, 'PREMIO_INDISPONIVEL');
select ajustar_carimbos(testes.id('fiel'), '84 98888-1111', 'Pedro', 2);
select testes.confere(testes.feitos('fiel', '84988881111') = 2, 'dono põe a contagem do cartão de papel');
select ajustar_carimbos(testes.id('fiel'), '84 98888-1111', '', 1);
select testes.confere(testes.feitos('fiel', '84988881111') = 1 and (select nome from cartoes where tel = '84988881111') = 'Pedro', 'dono corrige para menos sem perder o nome');
select ajustar_carimbos(testes.id('fiel'), '84 98888-1111', 'Pedro', 2);
update fidelidades set meta = 2;
select testes.confere(testes.premios('fiel', '84988881111') = 1, 'meta menor: quem já tem carimbos suficientes ganha na hora');
update fidelidades set premio_tipo = 'percentual', premio_percentual = 10;
select testes.confere((select tipo from premios p join cartoes c on c.id = p.cartao_id where c.tel = '84988881111') = 'gratis', 'mudar o prêmio não muda o que já foi ganho');
select usar_premio((select p.id from premios p join cartoes c on c.id = p.cartao_id where c.tel = '84988881111'));
select testes.confere(testes.premios('fiel', '84988881111') = 0, 'dono usa o prêmio no balcão');
update fidelidades set ativo = false;
select testes.atender(6, '84988881111', 'f_corte');
select testes.confere(testes.feitos('fiel', '84988881111') = 0, 'programa desligado não conta');
update fidelidades set ativo = true;
insert into atendimentos_avulsos (negocio_id, quando, descricao, valor_centavos, cliente_tel, item_id) values (testes.id('fiel'), now() - interval '2 days', 'Corte F', 4000, '84988881111', testes.id('f_corte'));
select testes.confere(testes.feitos('fiel', '84988881111') = 0, 'atendimento de antes de ligar não conta');
delete from itens where id = testes.id('f_barba');

-- Pedidos: valor mínimo, desconto em % com teto, taxa fora do desconto
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
update negocios set entrega = '{"retirada": true, "entrega": true, "taxa_padrao_centavos": 500, "taxas": []}' where id = testes.id('lfiel');
insert into fidelidades (negocio_id, meta, minimo_centavos, premio_tipo, premio_percentual, premio_max_centavos) values (testes.id('lfiel'), 2, 5000, 'percentual', 50, 2000);
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
create or replace function pg_temp.pedir(p_qtd int, p_extra jsonb) returns jsonb language sql as $f$
  select criar_pedido('lanche-fiel', jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('item_id', testes.id('l_x'), 'quantidade', p_qtd)),
    'entrega', 'entrega', 'bairro', 'Centro', 'endereco', 'Rua Um, 10', 'pagamento', 'pix', 'cliente_nome', 'Maria', 'cliente_tel', '84977776666') || p_extra) $f$;
select testes.confere((select count(*) from (select pg_temp.pedir(1, '{}') union all select pg_temp.pedir(2, '{}') union all select pg_temp.pedir(3, '{}')) t) = 3, 'três pedidos');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
set role authenticated;
update pedidos set status = 'concluido' where negocio_id = testes.id('lfiel') and subtotal_centavos <= 6000;
select testes.confere(testes.feitos('lfiel', '84977776666') = 1, 'pedido abaixo do mínimo não conta');
update pedidos set status = 'concluido' where negocio_id = testes.id('lfiel');
select testes.confere(testes.premios('lfiel', '84977776666') = 1, 'segundo pedido entregue dá o prêmio');
insert into testes.ids select 'lpremio', id::text from premios;
insert into testes.ids select 'ltoken', token from cartoes;
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select (r->>'desconto_centavos')::int = 2000 and (r->>'total_centavos')::int = 7000 + 500 from (select pg_temp.pedir(3,
  jsonb_build_object('premio_id', testes.id('lpremio'), 'cartao', (select valor from testes.ids where chave = 'ltoken'))) r) t), '50% até R$ 20 em R$ 90, com a taxa inteira');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
set role authenticated;
update pedidos set status = 'cancelado' where negocio_id = testes.id('lfiel') and premio_id is not null;
select testes.confere(testes.premios('lfiel', '84977776666') = 1, 'cancelar o pedido devolve o prêmio');
reset role;
select set_config('request.jwt.claim.sub', '', false);
delete from negocios where slug in ('barba-fiel', 'lanche-fiel');
select testes.confere((select count(*) from cartoes) + (select count(*) from premios) + (select count(*) from carimbos) + (select count(*) from fidelidades) = 0, 'apagar o negócio apaga cartões, carimbos e prêmios');

-- ---------------------------------------------------------------- cadastro pelo site e fim do teste (0014)
set role anon;
select testes.confere(link_livre('barbearia-do-ze') and not link_livre('studio-iris-natal') and not link_livre('painel') and not link_livre('Zé!') and not link_livre(null),
  'link livre: ocupado, reservado e inválido não passam');
select testes.espera_erro($$select conferir_cadastro('x-y-z', '5584911112222', 'a')$$, 'permission denied');
select testes.espera_erro($$select cadastrar_pelo_site('00000000-0000-0000-0000-0000000000c1', '{}')$$, 'permission denied');
reset role;
set role authenticated;
select testes.espera_erro($$select cadastrar_pelo_site('00000000-0000-0000-0000-0000000000c1', '{}')$$, 'permission denied');
reset role;

set role service_role;
select testes.confere(conferir_cadastro('studio-iris-natal', '5584911112222', 'a') = 'LINK_EM_USO', 'conferência recusa link em uso');
select testes.confere(conferir_cadastro('outra-iris', '5584966663333', 'a') = 'WHATSAPP_JA_USADO', 'conferência recusa WhatsApp que já tem página');
select testes.confere((select count(*) from generate_series(1, 5) where conferir_cadastro('barbearia-do-ze', '5584911112222', 'a') is null) = 5, 'cinco cadastros por hora do mesmo lugar');
select testes.confere(conferir_cadastro('barbearia-do-ze', '5584911112222', 'a') = 'MUITOS_CADASTROS', 'o sexto espera');
select testes.confere(conferir_cadastro('barbearia-do-ze', '5584911112222', 'b') is null, 'outro lugar não é afetado');
select cadastrar_pelo_site('00000000-0000-0000-0000-0000000000c1', '{"nome": "Barbearia do Zé", "slug": "barbearia-do-ze", "whatsapp": "5584911112222", "tema": "barbearia",
  "identidade": {"cor_fundo": "#FBF7EA", "cor_destaque": "#2E6B3E", "fonte_titulo": "rye", "frase": " ", "capa_layout": {"info": {"x": 0, "y": 50}}}}');
select testes.espera_erro($$select cadastrar_pelo_site('00000000-0000-0000-0000-0000000000c1', '{"nome": "Outra", "slug": "outra", "whatsapp": "5584911113333", "tema": "moda"}')$$, 'JA_TEM_NEGOCIO');
select testes.espera_erro($$select cadastrar_pelo_site('00000000-0000-0000-0000-0000000000c2', '{"nome": "Outra", "slug": "outra", "whatsapp": "5584911113333", "tema": "xis"}')$$, 'SEGMENTO_INVALIDO');
reset role;
insert into testes.ids select 'ze', id from negocios where slug = 'barbearia-do-ze';
select testes.confere((select origem = 'site' and status = 'teste' and vence_em = privado.hoje() + 45 from negocios where slug = 'barbearia-do-ze'), 'cadastro do site nasce com 45 dias de teste');
select testes.confere((select count(*) = 3 and not bool_or(ativo) from itens where negocio_id = testes.id('ze')), 'itens-modelo entram desligados');
select testes.confere((select count(*) = 0 from convites where negocio_id = testes.id('ze')), 'cadastro do site não deixa convite aberto');
select testes.confere((select fonte_titulo = 'rye' and cor_destaque = '#2E6B3E' and frase is null and capa_layout is not null from identidades where negocio_id = testes.id('ze')), 'a cara montada na landing é gravada');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
set role authenticated;
select testes.confere((select count(*) from membros) = 1, 'quem se cadastrou é o dono');
select testes.espera_erro($$update negocios set vence_em = vence_em + 100 where slug = 'barbearia-do-ze'$$, 'CAMPO_SO_ADMIN');
select testes.espera_erro($$update negocios set origem = 'convite' where slug = 'barbearia-do-ze'$$, 'CAMPO_SO_ADMIN');
update itens set ativo = true where nome = 'Corte' and negocio_id = testes.id('ze');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update negocios set vence_em = privado.hoje() where slug = 'barbearia-do-ze';
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from negocios where slug = 'barbearia-do-ze') = 1, 'no último dia do teste a página segue no ar');
select testes.confere(pagina_pausada('barbearia-do-ze') is null, 'no ar não aparece como pausada');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update negocios set vence_em = privado.hoje() - 1 where slug = 'barbearia-do-ze';
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from negocios where slug = 'barbearia-do-ze') = 0, 'teste vencido tira a página do ar');
select testes.confere((select count(*) from itens where negocio_id = testes.id('ze')) = 0, 'e esconde os itens');
select testes.confere((select p->>'nome' = 'Barbearia do Zé' and p->>'whatsapp' = '5584911112222' and p->'identidade'->>'fonte_titulo' = 'rye'
  and not (p->'identidade') ? 'atualizado_por' from pagina_pausada('barbearia-do-ze') p), 'página pausada mostra nome, cara e WhatsApp');
select testes.espera_erro($$select criar_agendamento('barbearia-do-ze', '{}')$$, '');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select testes.espera_erro($$insert into pedidos (negocio_id, numero, cliente_nome, cliente_tel, itens, subtotal_centavos, total_centavos, pagamento, entrega)
  values (testes.id('ze'), 1, 'x', '84999990000', '[]', 1, 1, 'pix', 'retirada')$$, 'NEGOCIO_INDISPONIVEL');
update negocios set status = 'ativo' where slug = 'barbearia-do-ze';
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from negocios where slug = 'barbearia-do-ze') = 1, 'plano ativo com vencimento passado continua no ar');
select testes.confere((select count(*) from itens where negocio_id = testes.id('ze')) = 3, 'com os dados como estavam');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update negocios set status = 'desativado' where slug = 'barbearia-do-ze';
select testes.confere(pagina_pausada('barbearia-do-ze') is null, 'desativada não aparece como pausada');
select testes.confere((select (r->>'negocio_id')::uuid is not null from criar_negocio('Convidada', 'convidada', '84911114444', 'moda') r), 'admin segue criando com convite');
select testes.confere((select vence_em = privado.hoje() + 45 and origem = 'convite' from negocios where slug = 'convidada'), 'convite também tem 45 dias');
delete from negocios where slug in ('barbearia-do-ze', 'convidada');
select set_config('request.jwt.claim.sub', '', false);

-- ---------------------------------------------------------------- comandas e pedidos na mesa (0015)
do $$
declare v_neg uuid; v_item uuid; v_var uuid;
begin
  v_neg := (_criar_negocio('Lanche da Praça', 'lanche-da-praca', '84922223333', 'comida', 'ativo')->>'negocio_id')::uuid;
  insert into itens (negocio_id, tipo, nome, preco_centavos) values (v_neg, 'produto', 'X-Bacon', 2600) returning id into v_item;
  insert into testes.ids values ('praca', v_neg), ('xbacon', v_item);
  insert into itens (negocio_id, tipo, nome, preco_centavos) values (v_neg, 'produto', 'Suco', 900) returning id into v_item;
  insert into variacoes (negocio_id, item_id, tamanho, estoque) values (v_neg, v_item, '300 ml', 10) returning id into v_var;
  insert into testes.ids values ('suco', v_item), ('suco300', v_var);
  insert into membros (negocio_id, usuario_id) values (v_neg, '00000000-0000-0000-0000-0000000000c1'),
    ((select valor::uuid from testes.ids where chave = 'comida'), '00000000-0000-0000-0000-0000000000c2');
end $$;
create function testes.v(p text) returns text language sql stable as $$ select valor from testes.ids where chave = p $$;
-- Itens de um pedido: x lanches e y sucos
create function testes.itens(x int, y int) returns jsonb language sql stable as $$
  select (case when x > 0 then jsonb_build_array(jsonb_build_object('item_id', testes.v('xbacon'), 'quantidade', x)) else '[]' end)
      || (case when y > 0 then jsonb_build_array(jsonb_build_object('item_id', testes.v('suco'), 'variacao_id', testes.v('suco300'), 'quantidade', y)) else '[]' end)
$$;
create function testes.lancar(p jsonb) returns jsonb language sql as $$ select lancar_pedido_mesa(testes.v('praca')::uuid, p) $$;
create function testes.comanda(p_mesa int) returns uuid language sql stable as $$
  select id from comandas where negocio_id = testes.v('praca')::uuid and numero = p_mesa and status = 'aberta' $$;
create function testes.estoque() returns int language sql stable as $$ select estoque from variacoes where id = testes.v('suco300')::uuid $$;
create function testes.fat(p text) returns int language sql stable as $$
  select (faturamento_pedidos(testes.v('praca')::uuid, (now() at time zone 'America/Fortaleza')::date - 1, (now() at time zone 'America/Fortaleza')::date)->'resumo'->>p)::int $$;
grant execute on all functions in schema testes to anon, authenticated;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
set role authenticated;
select testes.espera_erro($$select testes.lancar(jsonb_build_object('mesa', 5, 'itens', testes.itens(1, 0)))$$, 'COMANDAS_DESLIGADAS');
insert into atendimento_mesa (negocio_id, ativo) values (testes.v('praca')::uuid, true);

-- Equipe lança: a mesma mesa soma na mesma conta
select testes.lancar(jsonb_build_object('mesa', 5, 'itens', testes.itens(2, 1)));
select testes.lancar(jsonb_build_object('mesa', 5, 'cliente_nome', 'João', 'itens', testes.itens(0, 2)));
select testes.confere((select count(*) from comandas where numero = 5) = 1 and (select nome from comandas where numero = 5) = 'João', 'mesa: dois pedidos, uma comanda só');
select testes.confere((select sum(total_centavos) from pedidos where comanda_id = testes.comanda(5)) = 7900, 'mesa: preço vem do banco');
select testes.confere(testes.estoque() = 7, 'mesa: baixa o estoque');
select testes.confere(testes.fat('faturado') = 0 and testes.fat('comandas_abertas_centavos') = 7900, 'mesa: conta aberta ainda não é venda');
select testes.espera_erro($$select testes.lancar(jsonb_build_object('itens', testes.itens(1, 0)))$$, 'NOME_OBRIGATORIO');
select testes.espera_erro($$select testes.lancar(jsonb_build_object('mesa', 5, 'itens', '[]'::jsonb))$$, 'PEDIDO_VAZIO');
select testes.lancar(jsonb_build_object('cliente_nome', 'Carla', 'itens', testes.itens(1, 0)));
select testes.lancar(jsonb_build_object('cliente_nome', 'Carla', 'itens', testes.itens(1, 0)));
select testes.confere((select count(*) from comandas where nome = 'Carla') = 2, 'mesa: só com o nome, cada uma tem a sua conta');

-- Corrigir: tirar item, mudar de mesa, juntar
select tirar_item((select id from pedidos where comanda_id = testes.comanda(5) order by numero limit 1), 0, 'X-Bacon', 1);
select testes.confere((select sum(total_centavos) from pedidos where comanda_id = testes.comanda(5)) = 5300, 'mesa: tirar 1 de 2 refaz o total');
select tirar_item((select id from pedidos where comanda_id = testes.comanda(5) order by numero desc limit 1), 0, 'Suco', 2);
select testes.confere(testes.estoque() = 9 and (select count(*) from pedidos where comanda_id = testes.comanda(5) and status = 'cancelado') = 1,
  'mesa: tirar o último item cancela o pedido e devolve o estoque uma vez só');
select testes.espera_erro($$select tirar_item((select id from pedidos where comanda_id = testes.comanda(5) order by numero limit 1), 0, 'Suco', 1)$$, 'CONTA_MUDOU');
select testes.lancar(jsonb_build_object('mesa', 2, 'itens', testes.itens(1, 0)));
select testes.espera_erro($$select mudar_comanda(testes.comanda(2), 5, '')$$, 'MESA_OCUPADA');
select mudar_comanda(testes.comanda(2), 7, 'Bia');
select juntar_comandas(testes.comanda(7), testes.comanda(5));
select testes.confere(testes.comanda(7) is null and (select sum(total_centavos) from pedidos where comanda_id = testes.comanda(5) and status <> 'cancelado') = 6100,
  'mesa: juntar passa os pedidos e libera o número');

-- Fechar, reabrir e cancelar
select testes.espera_erro($$select fechar_comanda(testes.comanda(5), 'pix', 5300)$$, 'CONTA_MUDOU');
select testes.espera_erro($$select fechar_comanda(testes.comanda(5), null, 6100)$$, 'PAGAMENTO_INVALIDO');
insert into testes.ids select 'c5', testes.comanda(5);
select fechar_comanda(testes.v('c5')::uuid, 'pix', 6100);
select testes.confere(testes.fat('faturado') = 6100 and testes.fat('mesas') = 2 and testes.fat('em_andamento') = 0, 'mesa: fechou, virou venda');
select testes.espera_erro($$select fechar_comanda(testes.v('c5')::uuid, 'pix', 0)$$, 'COMANDA_FECHADA');
select testes.lancar(jsonb_build_object('mesa', 5, 'itens', testes.itens(0, 1)));
select testes.confere(testes.comanda(5) <> testes.v('c5')::uuid, 'mesa: depois de fechar, o próximo pedido abre conta nova');
select testes.espera_erro($$select reabrir_comanda(testes.v('c5')::uuid)$$, 'MESA_OCUPADA');
select cancelar_comanda(testes.comanda(5));
select testes.confere(testes.estoque() = 9, 'mesa: cancelar a comanda devolve o estoque');
select reabrir_comanda(testes.v('c5')::uuid);
select testes.confere(testes.fat('faturado') = 0 and testes.comanda(5) = testes.v('c5')::uuid, 'mesa: reabrir tira a venda do faturamento');
select testes.espera_erro($$insert into comandas (negocio_id, numero) values (testes.v('praca')::uuid, 9)$$, 'row-level security');
reset role;

-- Outro dono não vê nem mexe
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
set role authenticated;
select testes.confere((select count(*) from comandas) = 0 and (select count(*) from atendimento_mesa) = 0, 'mesa: outro dono não vê as comandas');
select testes.espera_erro($$select fechar_comanda(testes.v('c5')::uuid, 'pix', 6100)$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select reabrir_comanda(testes.v('c5')::uuid)$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select tirar_item((select id from pedidos limit 1), 0, 'X-Bacon', 1)$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select codigos_das_mesas(testes.v('praca')::uuid)$$, 'SEM_PERMISSAO');
select testes.espera_erro($$select testes.lancar(jsonb_build_object('comanda_id', testes.v('c5'), 'itens', testes.itens(1, 0)))$$, 'SEM_PERMISSAO');
reset role;

-- QR code
insert into testes.ids select 'cod' || (x->>'mesa'), x->>'codigo' from (select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false)) s,
  jsonb_array_elements(codigos_das_mesas(testes.v('praca')::uuid)) x;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere(mesa_do_qr('lanche-da-praca', 8, testes.v('cod8')) is null, 'QR: desligado não vale');
select testes.confere((select count(*) from comandas) = 0 and (select count(*) from atendimento_mesa) = 0, 'QR: visitante não lê comandas nem o segredo');
select testes.espera_erro($$select lancar_pedido_mesa(testes.v('praca')::uuid, '{}')$$, 'permission denied');
reset role;
update atendimento_mesa set qr = true where negocio_id = testes.v('praca')::uuid;
create function testes.pedir(p_mesa int, p_token text, p_nome text, p_pag text default null) returns jsonb language sql as $$
  select pedir_na_mesa('lanche-da-praca', jsonb_build_object('mesa', p_mesa, 'codigo', testes.v('cod' || p_mesa), 'comanda', p_token,
    'cliente_nome', p_nome, 'pagamento', p_pag, 'itens', testes.itens(1, 0))) $$;
grant execute on all functions in schema testes to anon, authenticated;
set role anon;
select testes.confere(mesa_do_qr('lanche-da-praca', 8, testes.v('cod7')) is null and mesa_do_qr('lanche-da-praca', 8, testes.v('cod8'))->>'mesa' = '8', 'QR: o código de uma mesa não serve em outra');
create temp table qr1 as select testes.pedir(8, null, null) as r;
select testes.confere((select not (r->>'aceito')::boolean from qr1), 'QR: pedido espera o dono aceitar');
select testes.confere((select testes.pedir(8, null, 'Ana')->>'comanda') = (select r->>'comanda' from qr1), 'QR: quem está na mesma mesa cai na mesma conta');
select testes.confere((select conta_da_mesa('lanche-da-praca', r->>'comanda')->>'total_centavos' from qr1)::int = 5200, 'QR: o cliente vê a conta');
select testes.confere(conta_da_mesa('chapa-quente', (select r->>'comanda' from qr1)) is null, 'QR: a conta não abre por outro negócio');
select testes.espera_erro($$select testes.pedir(0, null, '')$$, 'NOME_OBRIGATORIO');
insert into qr1 select testes.pedir(0, null, 'Duda');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
set role authenticated;
select testes.espera_erro($$select fechar_comanda(testes.comanda(8), 'pix', 5200)$$, 'PEDIDO_SEM_ACEITE');
select testes.confere(testes.fat('comandas_abertas_centavos') = 6100 + 5200, 'QR: o que falta aceitar não soma nas contas abertas');
update pedidos set aceito = true, status = 'separando' where comanda_id = testes.comanda(8) and cliente_nome = 'Ana';
update pedidos set status = 'cancelado' where comanda_id = testes.comanda(8) and cliente_nome = '';
select testes.confere(testes.comanda(8) is not null, 'QR: recusar um pedido não fecha a conta que tem outro');
select juntar_comandas(testes.comanda(8), testes.comanda(5));
reset role;
set role anon;
select testes.confere((select conta_da_mesa('lanche-da-praca', r->>'comanda')->>'mesa' from qr1 limit 1) = '5', 'QR: conta juntada, o celular acompanha a nova');
select testes.confere((select testes.pedir(8, r->>'comanda', 'Ana')->>'comanda' from qr1 limit 1) <> (select r->>'comanda' from qr1 limit 1), 'QR: e o próximo pedido entra nela');
reset role;
select testes.confere((select count(*) from pedidos where comanda_id = testes.comanda(5) and origem = 'qr' and not aceito and status = 'novo') = 1, 'QR: pedido novo na conta juntada');
-- Recusar o único pedido some com a conta
update pedidos set status = 'cancelado' where cliente_nome = 'Duda';
select testes.confere((select status from comandas where nome = 'Duda') = 'cancelada', 'QR: recusar o único pedido encerra a conta');

-- Pagamento na hora, entrada direta: tudo pago e entregue fecha sozinho
update atendimento_mesa set pagamento = 'na_hora', aceite = 'automatico' where negocio_id = testes.v('praca')::uuid;
set role anon;
select testes.espera_erro($$select testes.pedir(3, null, 'Leo')$$, 'PAGAMENTO_INVALIDO');
select testes.confere((testes.pedir(3, null, 'Leo', 'pix')->>'aceito')::boolean, 'na hora: entra direto quando o dono quer');
reset role;
set role authenticated;
update pedidos set pago_em = now() where comanda_id = testes.comanda(3);
select testes.confere(testes.comanda(3) is not null, 'na hora: pago mas não entregue segue aberta');
update pedidos set status = 'concluido' where comanda_id = testes.comanda(3);
select testes.confere(testes.comanda(3) is null and testes.fat('faturado') = 2600, 'na hora: pago e entregue fecha sozinho e é venda');
select testes.lancar(jsonb_build_object('mesa', 4, 'pagamento', 'dinheiro', 'itens', testes.itens(1, 0)));
select testes.espera_erro($$select cancelar_comanda(testes.comanda(4))$$, 'COMANDA_PAGA');
select fechar_comanda(testes.comanda(4), null, 0);
select testes.confere(testes.fat('faturado') = 5200, 'na hora: conta já paga fecha sem pedir pagamento');
reset role;
set role anon;
select testes.confere((select count(*) from (select testes.pedir(9, null, 'Teo', 'pix') from generate_series(1, 10)) x) = 10, 'QR: dez pedidos seguidos passam');
select testes.espera_erro($$select testes.pedir(9, null, 'Teo', 'pix')$$, 'MUITOS_PEDIDOS');
select testes.espera_erro($$select criar_pedido('lanche-da-praca', jsonb_build_object('cliente_nome', 'Zé', 'cliente_tel', '84999990000', 'pagamento', 'pix', 'entrega', 'mesa', 'itens', testes.itens(1, 0)))$$, 'ENTREGA_INVALIDA');
reset role;
delete from negocios where id = testes.v('praca')::uuid;
select testes.confere((select count(*) from comandas) = 0, 'apagar o negócio leva as comandas');
select set_config('request.jwt.claim.sub', '', false);

\echo 'TODOS OS TESTES DO BANCO PASSARAM'
