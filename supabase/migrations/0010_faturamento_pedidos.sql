-- 0010_faturamento_pedidos.sql
-- Faturamento da loja e da lanchonete: todo pedido que não foi cancelado conta como venda, mesmo que o dono
-- esqueça de marcar "Entregue". Os que ainda estão em andamento aparecem à parte, só para informação.
-- Mesmo formato de período da função faturamento (0007): [p_inicio, p_fim] no fuso do negócio, comparado
-- com o período anterior de mesmo tamanho.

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
           p.criado_em >= v_ini as atual, (p.criado_em at time zone v_fuso) as local_ts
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
  venda as (select * from idx where status <> 'cancelado' and atual)
  select jsonb_build_object(
    'resumo', jsonb_build_object(
      'faturado', coalesce((select sum(total_centavos) from venda), 0),
      'faturado_anterior', coalesce((select sum(total_centavos) from idx where status <> 'cancelado' and not atual), 0),
      'pedidos', (select count(*) from venda),
      'pedidos_anterior', (select count(*) from idx where status <> 'cancelado' and not atual),
      'produtos_centavos', coalesce((select sum(subtotal_centavos) from venda), 0),
      'taxas_centavos', coalesce((select sum(taxa_centavos) from venda), 0),
      'itens', coalesce((select sum((e->>'quantidade')::int) from venda, jsonb_array_elements(venda.itens) e), 0),
      'em_andamento', (select count(*) from venda where status <> 'concluido'),
      'em_andamento_centavos', coalesce((select sum(total_centavos) from venda where status <> 'concluido'), 0),
      'cancelados', (select count(*) from idx where status = 'cancelado' and atual),
      'cancelados_centavos', coalesce((select sum(total_centavos) from idx where status = 'cancelado' and atual), 0),
      'entregas', (select count(*) from venda where entrega = 'entrega'),
      'retiradas', (select count(*) from venda where entrega = 'retirada'),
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
        'atual', coalesce((select sum(total_centavos) from idx where status <> 'cancelado' and atual and idx.i = g.i), 0),
        'anterior', coalesce((select sum(total_centavos) from idx where status <> 'cancelado' and not atual and idx.i = g.i), 0),
        'atendimentos', (select count(*) from idx where status <> 'cancelado' and atual and idx.i = g.i)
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
revoke execute on function public.faturamento_pedidos(uuid, date, date, text) from public, anon;
grant execute on function public.faturamento_pedidos(uuid, date, date, text) to authenticated;
