-- 0011_folgas_senha.sql
-- Fase 3: folgas e feriados com o fuso do negócio, dias fechados na página pública, WhatsApp de suporte para
-- quem esqueceu a senha, e o endereço /nova-senha reservado.
-- Quais serviços cada profissional faz já é respeitado por horarios_livres (tabela profissional_servicos, 0001):
-- profissional sem nenhuma linha lá faz todos os serviços.

-- /nova-senha é uma tela do sistema: nenhum negócio pode usar esse link
alter table negocios drop constraint if exists negocios_slug_check1;
alter table negocios drop constraint if exists negocios_slug_reservado;
alter table negocios add constraint negocios_slug_reservado
  check (slug <> all (array['painel', 'plataforma', 'admin', 'login', 'entrar', 'sair', 'cadastro', 'conta', 'api', 'app',
                            'www', 'ajuda', 'suporte', 'planos', 'precos', 'termos', 'privacidade', 'blog', 'convite',
                            'escolheaqui', 'nova-senha', 'senha', 'demo']));

alter table bloqueios add constraint bloqueios_motivo_tamanho check (length(motivo) <= 60);
alter table bloqueios add constraint bloqueios_periodo_valido check (not isempty(periodo) and lower(periodo) is not null and upper(periodo) is not null);

-- Folga ou feriado. Datas e horas no fuso do negócio; sem horas = dias inteiros de p_de até p_ate.
-- p_profissional nulo = o negócio todo. Devolve o id e quantos horários já marcados caem no período
-- (eles continuam marcados: o dono decide se avisa o cliente).
create or replace function public.criar_bloqueio(
  p_negocio uuid, p_profissional uuid, p_de date, p_ate date,
  p_hora_inicio time default null, p_hora_fim time default null, p_motivo text default null
) returns jsonb language plpgsql security definer set search_path = public, privado as $$
declare
  v_fuso text; v_ini timestamptz; v_fim timestamptz; v_id uuid; v_conflitos int;
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  if p_profissional is not null and not exists (select 1 from profissionais where id = p_profissional and negocio_id = p_negocio) then
    raise exception 'PROFISSIONAL_INVALIDO';
  end if;
  if p_ate < p_de or p_ate - p_de > 366 then raise exception 'PERIODO_INVALIDO'; end if;
  if (p_hora_inicio is null) <> (p_hora_fim is null) then raise exception 'PERIODO_INVALIDO'; end if;
  select fuso into v_fuso from negocios where id = p_negocio;

  if p_hora_inicio is null then
    v_ini := p_de::timestamp at time zone v_fuso;
    v_fim := (p_ate + 1)::timestamp at time zone v_fuso;
  else
    if p_ate <> p_de or p_hora_fim <= p_hora_inicio then raise exception 'PERIODO_INVALIDO'; end if;
    v_ini := (p_de + p_hora_inicio) at time zone v_fuso;
    v_fim := (p_de + p_hora_fim) at time zone v_fuso;
  end if;

  insert into bloqueios (negocio_id, profissional_id, periodo, motivo)
  values (p_negocio, p_profissional, tstzrange(v_ini, v_fim), nullif(trim(coalesce(p_motivo, '')), ''))
  returning id into v_id;

  select count(*) into v_conflitos from agendamentos a
  where a.negocio_id = p_negocio and a.status in ('pendente', 'confirmado')
    and (p_profissional is null or a.profissional_id = p_profissional)
    and a.periodo && tstzrange(v_ini, v_fim);

  return jsonb_build_object('id', v_id, 'conflitos', v_conflitos);
end $$;
revoke execute on function public.criar_bloqueio(uuid, uuid, date, date, time, time, text) from public, anon;
grant execute on function public.criar_bloqueio(uuid, uuid, date, date, time, time, text) to authenticated;

-- Dias em que ninguém atende por folga ou feriado (o dia inteiro), para a página pública mostrar "fechado".
-- Um dia fecha quando cada profissional ativo tem o dia todo bloqueado (por bloqueio dele ou do negócio).
create or replace function public.dias_fechados(p_negocio uuid, p_de date, p_ate date)
returns date[] language sql stable security definer set search_path = public, privado as $$
  select coalesce(array_agg(d::date order by d), '{}')
  from negocios n, generate_series(p_de, least(p_ate, p_de + 62), interval '1 day') d
  where n.id = p_negocio and n.status in ('teste', 'ativo')
    and exists (select 1 from profissionais p where p.negocio_id = n.id and p.ativo)
    and not exists (
      select 1 from profissionais p
      where p.negocio_id = n.id and p.ativo
        and not exists (
          select 1 from bloqueios b
          where b.negocio_id = n.id and (b.profissional_id is null or b.profissional_id = p.id)
            and b.periodo @> tstzrange(d::date::timestamp at time zone n.fuso, (d::date + 1)::timestamp at time zone n.fuso)));
$$;
revoke execute on function public.dias_fechados(uuid, date, date) from public;
grant execute on function public.dias_fechados(uuid, date, date) to anon, authenticated;

-- WhatsApp de suporte para a tela "Esqueci minha senha" (antes de entrar, sem login)
create or replace function public.whatsapp_suporte() returns text
language sql stable security definer set search_path = public as $$
  select whatsapp_suporte from plataforma_config limit 1;
$$;
revoke execute on function public.whatsapp_suporte() from public;
grant execute on function public.whatsapp_suporte() to anon, authenticated;
