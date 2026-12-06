-- 0007_faturamento.sql
-- Faturamento do dono: atendimento que passou conta sozinho como realizado (menos cancelados e faltas),
-- valor cobrado diferente do preço, atendimentos avulsos (cliente que chegou sem agendar) e a função de resumo.

alter table agendamentos drop constraint if exists agendamentos_status_check;
alter table agendamentos add constraint agendamentos_status_check
  check (status in ('pendente', 'confirmado', 'concluido', 'cancelado', 'faltou'));
-- Quando o dono cobra diferente do preço (desconto, adicional). Vazio = o valor do agendamento.
alter table agendamentos add column if not exists valor_cobrado_centavos int check (valor_cobrado_centavos >= 0);
create index if not exists agendamentos_negocio_inicio on agendamentos (negocio_id, (lower(periodo)));

create table atendimentos_avulsos (
  id               uuid primary key default gen_random_uuid(),
  negocio_id       uuid not null references negocios(id) on delete cascade,
  quando           timestamptz not null default now(),
  descricao        text not null check (length(descricao) between 1 and 120),
  valor_centavos   int not null check (valor_centavos >= 0),
  cliente_nome     text check (length(cliente_nome) <= 80),
  cliente_tel      text check (length(cliente_tel) <= 20),
  profissional_id  uuid references profissionais(id) on delete set null,
  criado_em        timestamptz not null default now()
);
create index atendimentos_avulsos_negocio on atendimentos_avulsos (negocio_id, quando);
alter table atendimentos_avulsos enable row level security;
create policy avulsos_membro on atendimentos_avulsos for all to authenticated
  using (privado.eh_membro(negocio_id) or privado.eh_admin())
  with check (privado.eh_membro(negocio_id) or privado.eh_admin());

-- Resumo do período [p_inicio, p_fim] (datas no fuso do negócio) e do período anterior de mesmo tamanho.
-- p_agrupar: 'hora' (um dia), 'dia', 'semana' ou 'mes'.
create or replace function public.faturamento(p_negocio uuid, p_inicio date, p_fim date, p_agrupar text default 'dia')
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

  with base as (
    select lower(a.periodo) as quando, coalesce(a.valor_cobrado_centavos, a.valor_centavos) as valor,
           a.status, a.servicos, regexp_replace(a.cliente_tel, '\D', '', 'g') as tel, a.profissional_id
    from agendamentos a
    where a.negocio_id = p_negocio and lower(a.periodo) >= v_ini_ant and lower(a.periodo) < v_fim
    union all
    select v.quando, v.valor_centavos, 'avulso',
           jsonb_build_array(jsonb_build_object('nome', v.descricao, 'preco_centavos', v.valor_centavos)),
           regexp_replace(coalesce(v.cliente_tel, ''), '\D', '', 'g'), v.profissional_id
    from atendimentos_avulsos v
    where v.negocio_id = p_negocio and v.quando >= v_ini_ant and v.quando < v_fim
  ),
  cl as (
    select b.*,
      case when status = 'cancelado' then 'cancelado'
           when status = 'faltou' then 'faltou'
           when status in ('concluido', 'avulso') or quando <= now() then 'realizado'
           else 'a_receber' end as situacao,
      quando >= v_ini as atual,
      (quando at time zone v_fuso) as local_ts
    from base b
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
  real as (select * from idx where situacao = 'realizado' and atual)
  select jsonb_build_object(
    'resumo', jsonb_build_object(
      'faturado', coalesce((select sum(valor) from real), 0),
      'faturado_anterior', coalesce((select sum(valor) from idx where situacao = 'realizado' and not atual), 0),
      'atendimentos', (select count(*) from real),
      'atendimentos_anterior', (select count(*) from idx where situacao = 'realizado' and not atual),
      'a_receber', coalesce((select sum(valor) from idx where situacao = 'a_receber' and atual), 0),
      'horarios_a_receber', (select count(*) from idx where situacao = 'a_receber' and atual),
      'faltas', (select count(*) from idx where situacao = 'faltou' and atual),
      'cancelados', (select count(*) from idx where situacao = 'cancelado' and atual),
      'avulsos', (select count(*) from real where status = 'avulso'),
      'clientes', (select count(distinct tel) from real where tel <> ''),
      'clientes_voltaram', (select count(distinct r1.tel) from real r1 where r1.tel <> '' and (
          exists (select 1 from agendamentos a2 where a2.negocio_id = p_negocio and a2.status not in ('cancelado', 'faltou')
                  and regexp_replace(a2.cliente_tel, '\D', '', 'g') = r1.tel and lower(a2.periodo) < r1.quando)
          or exists (select 1 from atendimentos_avulsos v2 where v2.negocio_id = p_negocio
                  and regexp_replace(coalesce(v2.cliente_tel, ''), '\D', '', 'g') = r1.tel and v2.quando < r1.quando)))
    ),
    'serie', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'i', g.i,
        'inicio', case p_agrupar when 'hora' then p_inicio when 'dia' then p_inicio + g.i
                    when 'semana' then p_inicio + g.i * 7
                    else (date_trunc('month', p_inicio) + make_interval(months => g.i))::date end,
        'atual', coalesce((select sum(valor) from idx where situacao = 'realizado' and atual and idx.i = g.i), 0),
        'anterior', coalesce((select sum(valor) from idx where situacao = 'realizado' and not atual and idx.i = g.i), 0),
        'atendimentos', (select count(*) from idx where situacao = 'realizado' and atual and idx.i = g.i)
      ) order by g.i), '[]')
      from generate_series(0, v_n - 1) g(i)
    ),
    'servicos', (
      select coalesce(jsonb_agg(s order by (s->>'valor')::int desc), '[]') from (
        select jsonb_build_object('nome', e->>'nome', 'quantidade', count(*), 'valor', sum((e->>'preco_centavos')::int)) s
        from real, jsonb_array_elements(real.servicos) e
        group by e->>'nome' order by sum((e->>'preco_centavos')::int) desc limit 6) t
    ),
    'dias_semana', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', d, 'atendimentos', n, 'valor', v) order by d), '[]') from (
        select extract(isodow from local_ts)::int d, count(*) n, sum(valor) v from real group by 1) t
    ),
    'horas', (
      select coalesce(jsonb_agg(jsonb_build_object('hora', h, 'atendimentos', n) order by h), '[]') from (
        select extract(hour from local_ts)::int h, count(*) n from real group by 1) t
    ),
    'profissionais', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', coalesce(p.nome, 'Sem profissional'), 'atendimentos', t.n, 'valor', t.v) order by t.v desc), '[]')
      from (select profissional_id, count(*) n, sum(valor) v from real group by 1) t
      left join profissionais p on p.id = t.profissional_id
    )
  ) into r;
  return r;
end $$;
revoke execute on function public.faturamento(uuid, date, date, text) from public, anon;
grant execute on function public.faturamento(uuid, date, date, text) to authenticated;
