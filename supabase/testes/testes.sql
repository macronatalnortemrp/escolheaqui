-- Testes do banco. Rodados por scripts/testar-banco.sh num Postgres local descartável.
\set ON_ERROR_STOP 1
\set QUIET 1

create schema testes;
grant usage on schema testes to anon, authenticated;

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
select testes.confere((select count(*) from plataforma_config) = 1, 'dono lê o WhatsApp de suporte');
update plataforma_config set whatsapp_suporte = '5584900000000';
select testes.confere((select whatsapp_suporte from plataforma_config) is null, 'dono não muda o WhatsApp de suporte');
select testes.confere((select status from agendamentos where cliente_nome = 'Juliana') = 'confirmado', 'dono confirma agendamento');

-- ---------------------------------------------------------------- outra pessoa logada
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select testes.confere((select count(*) from agendamentos) = 0, 'outra pessoa logada não vê agendamentos');
select testes.espera_erro($$select criar_negocio('X', 'xyz-abc', '84999990000', 'moda')$$, 'SO_ADMIN');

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

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select testes.confere((select count(*) from negocios where slug = 'acai-do-porto') = 0, 'negócio suspenso sai do ar');
select testes.confere((select cor_fundo from identidades limit 1) = '#FFFFFF', 'visitante lê a identidade do negócio no ar');
select testes.confere((select count(*) from identidades_historico) = 0, 'visitante não vê o histórico');
select testes.espera_erro($$select criar_pedido('acai-do-porto', '{}')$$, 'NEGOCIO_INDISPONIVEL');
reset role;

select testes.espera_erro($$select _criar_negocio('Teste', 'painel', '84999990000', 'moda')$$, 'negocios_slug_check');
select testes.confere(true, 'endereço reservado é recusado');

\echo 'TODOS OS TESTES DO BANCO PASSARAM'
