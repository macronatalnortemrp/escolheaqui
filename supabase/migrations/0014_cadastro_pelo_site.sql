-- 0014_cadastro_pelo_site.sql
-- Cadastro sozinho pelo site: a pessoa monta a página na landing, cria a conta em /cadastro e entra no painel.
-- Teste grátis de 45 dias (eram 14). Quando o teste acaba, a página sai do ar e os dados ficam guardados.
-- Só o teste pausa sozinho: negócio com plano ativo e vencimento passado continua no ar até o admin suspender.

-- O dia de hoje para contar o teste (o banco roda em UTC)
create or replace function privado.hoje() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Fortaleza')::date $$;

-- ---------------------------------------------------------------------------
-- Fim do teste: a página sai do ar
-- ---------------------------------------------------------------------------
create or replace function privado.situacao_no_ar(p_status text, p_vence_em date) returns boolean
language sql stable set search_path = '' as $$
  select p_status = 'ativo' or (p_status = 'teste' and (p_vence_em is null or p_vence_em >= privado.hoje()));
$$;

create or replace function privado.negocio_no_ar(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from negocios where id = p_negocio and privado.situacao_no_ar(status, vence_em));
$$;

drop policy if exists negocios_publico on negocios;
create policy negocios_publico on negocios for select using (privado.situacao_no_ar(status, vence_em));

-- Página aberta antes de o teste acabar não consegue mais pedir nem marcar
create or replace function privado.exigir_no_ar() returns trigger
language plpgsql security definer set search_path = public, privado as $$
begin
  if not negocio_no_ar(new.negocio_id) then raise exception 'NEGOCIO_INDISPONIVEL'; end if;
  return new;
end $$;
revoke execute on function privado.exigir_no_ar() from public, anon, authenticated;
create trigger pedidos_no_ar before insert on pedidos for each row execute function privado.exigir_no_ar();
create trigger agendamentos_no_ar before insert on agendamentos for each row execute function privado.exigir_no_ar();

-- O que a página em pausa mostra ao cliente. Nulo = não existe, está no ar ou foi desativada.
create or replace function public.pagina_pausada(p_slug text) returns jsonb
language sql stable security definer set search_path = public, privado as $$
  select jsonb_build_object('nome', n.nome, 'tema', n.tema, 'whatsapp', n.whatsapp,
                            'identidade', to_jsonb(i) - 'atualizado_por' - 'atualizado_em')
  from negocios n left join identidades i on i.negocio_id = n.id
  where n.slug = p_slug and n.status in ('teste', 'suspenso') and not situacao_no_ar(n.status, n.vence_em);
$$;
revoke execute on function public.pagina_pausada(text) from public;
grant execute on function public.pagina_pausada(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- De onde veio o negócio, e 45 dias de teste
-- ---------------------------------------------------------------------------
alter table negocios add column if not exists origem text not null default 'convite' check (origem in ('convite', 'site'));

create or replace function privado.proteger_campos_admin() returns trigger
language plpgsql security definer set search_path = public, privado as $$
begin
  if not eh_admin() and (
       new.status      is distinct from old.status
    or new.vence_em    is distinct from old.vence_em
    or new.segmento_id is distinct from old.segmento_id
    or new.tema        is distinct from old.tema
    or new.modulos     is distinct from old.modulos
    or new.recursos    is distinct from old.recursos
    or new.slug        is distinct from old.slug
    or (auth.uid() is not null and new.origem is distinct from old.origem)  -- quem marca é o cadastro pelo site
  ) then
    raise exception 'CAMPO_SO_ADMIN' using hint = 'Plano, segmento, tema, recursos e link só mudam no painel da plataforma';
  end if;
  return new;
end $$;

-- Mesmas funções de 0003, só com o prazo novo
do $$
declare f text;
begin
  foreach f in array array['public._criar_negocio', 'public.criar_negocio'] loop
    execute replace(pg_get_functiondef((f || '(text, text, text, text, text, date)')::regprocedure),
                    'CURRENT_DATE + 14', 'privado.hoje() + 45');
  end loop;
end $$;

-- Quem já está em teste também ganha os 45 dias, contados da criação (nunca encurta o prazo)
alter table negocios disable trigger negocios_protege;
update negocios set vence_em = greatest(vence_em, (criado_em at time zone 'America/Fortaleza')::date + 45)
where status = 'teste' and vence_em is not null;
alter table negocios enable trigger negocios_protege;

-- ---------------------------------------------------------------------------
-- Cadastro pelo site
-- ---------------------------------------------------------------------------
create or replace function privado.links_reservados() returns text[]
language sql immutable set search_path = '' as $$
  select array['painel', 'plataforma', 'admin', 'login', 'entrar', 'sair', 'cadastro', 'conta', 'api', 'app',
               'www', 'ajuda', 'suporte', 'planos', 'precos', 'termos', 'privacidade', 'blog', 'convite',
               'escolheaqui', 'nova-senha', 'senha', 'demo'];
$$;
alter table negocios drop constraint if exists negocios_slug_reservado;
alter table negocios add constraint negocios_slug_reservado check (slug <> all (privado.links_reservados()));

create or replace function public.link_livre(p_slug text) returns boolean
language sql stable security definer set search_path = public, privado as $$
  select coalesce(p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(p_slug) between 3 and 40
    and p_slug <> all (links_reservados()) and not exists (select 1 from negocios where slug = p_slug), false);
$$;
revoke execute on function public.link_livre(text) from public;
grant execute on function public.link_livre(text) to anon, authenticated;

-- Contra robôs: quantos cadastros cada endereço de internet fez (guardado embaralhado, por 2 dias)
create table privado.cadastros_site (
  id        bigint generated always as identity primary key,
  origem    text not null,
  criado_em timestamptz not null default now()
);
create index cadastros_site_origem on privado.cadastros_site(origem, criado_em);
alter table privado.cadastros_site enable row level security;
revoke all on privado.cadastros_site from public, anon, authenticated;

-- Conferência antes de criar a conta. Nulo = pode seguir; senão, o código do erro.
create or replace function public.conferir_cadastro(p_slug text, p_whatsapp text, p_origem text) returns text
language plpgsql security definer set search_path = public, privado as $$
begin
  if not link_livre(p_slug) then return 'LINK_EM_USO'; end if;
  if exists (select 1 from negocios where whatsapp = p_whatsapp) then return 'WHATSAPP_JA_USADO'; end if;
  perform pg_advisory_xact_lock(hashtext('cadastros_site'));
  delete from cadastros_site where criado_em < now() - interval '2 days';
  if (select count(*) from cadastros_site where origem = p_origem and criado_em > now() - interval '1 hour') >= 5
     or (select count(*) from cadastros_site where criado_em > now() - interval '1 day') >= 200 then
    return 'MUITOS_CADASTROS';
  end if;
  insert into cadastros_site (origem) values (p_origem);
  return null;
end $$;

-- Cria o negócio da conta nova, com a cara montada na landing. Os itens-modelo entram desligados:
-- o dono confere o preço e liga. p_dados: nome, slug, whatsapp, tema, identidade {cores, fonte, frase, capa_layout}.
create or replace function public.cadastrar_pelo_site(p_usuario uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare v_id uuid; v_seg text; v jsonb := coalesce(p_dados->'identidade', '{}');
begin
  if exists (select 1 from membros where usuario_id = p_usuario) then raise exception 'JA_TEM_NEGOCIO'; end if;
  select id into v_seg from segmentos where tema = p_dados->>'tema' order by id limit 1;
  v_id := (_criar_negocio(p_dados->>'nome', p_dados->>'slug', p_dados->>'whatsapp', v_seg)->>'negocio_id')::uuid;
  delete from convites where negocio_id = v_id;
  update negocios set origem = 'site' where id = v_id;
  update itens set ativo = false where negocio_id = v_id;
  insert into membros (negocio_id, usuario_id, papel) values (v_id, p_usuario, 'dono');
  insert into identidades (negocio_id, cor_fundo, cor_cartao, cor_texto, cor_destaque, cor_detalhe, fonte_titulo, frase, capa_layout, atualizado_por)
  values (v_id, v->>'cor_fundo', v->>'cor_cartao', v->>'cor_texto', v->>'cor_destaque', v->>'cor_detalhe',
          v->>'fonte_titulo', nullif(trim(v->>'frase'), ''), nullif(v->'capa_layout', 'null'), p_usuario);
  return jsonb_build_object('negocio_id', v_id, 'slug', p_dados->>'slug');
end $$;

-- Só a Edge Function "cadastro" (chave de serviço) chama estas duas
revoke execute on function public.conferir_cadastro(text, text, text) from public, anon, authenticated;
revoke execute on function public.cadastrar_pelo_site(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.conferir_cadastro(text, text, text) to service_role;
grant execute on function public.cadastrar_pelo_site(uuid, jsonb) to service_role;
