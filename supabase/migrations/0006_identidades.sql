-- 0006_identidades.sql
-- A "cara" de cada cliente numa tabela própria: 5 cores, 2 fontes, logo, foto da capa, textura de fundo e textos.
-- Cor ou fonte vazia = usa a do tema do segmento. Toda alteração guarda a versão anterior (botão Desfazer).

create table identidades (
  negocio_id     uuid primary key references negocios(id) on delete cascade,
  cor_fundo      text check (cor_fundo    ~ '^#[0-9A-F]{6}$'),
  cor_cartao     text check (cor_cartao   ~ '^#[0-9A-F]{6}$'),
  cor_texto      text check (cor_texto    ~ '^#[0-9A-F]{6}$'),
  cor_destaque   text check (cor_destaque ~ '^#[0-9A-F]{6}$'),
  cor_detalhe    text check (cor_detalhe  ~ '^#[0-9A-F]{6}$'),
  fonte_titulo   text check (fonte_titulo ~ '^[a-z0-9-]{2,40}$'),
  fonte_texto    text check (fonte_texto  ~ '^[a-z0-9-]{2,40}$'),
  logo_url       text,
  capa_url       text,
  textura_url    text,
  escurecer      smallint not null default 45 check (escurecer between 0 and 80),
  frase          text check (length(frase) <= 60),
  subtitulo      text check (length(subtitulo) <= 120),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid default auth.uid()
);

create table identidades_historico (
  id          bigint generated always as identity primary key,
  negocio_id  uuid not null references negocios(id) on delete cascade,
  dados       jsonb not null,
  criado_em   timestamptz not null default now()
);
create index identidades_historico_negocio on identidades_historico(negocio_id, id desc);

-- Antes de cada alteração, guarda como estava (mantém as 15 últimas versões)
create or replace function privado.guardar_identidade() returns trigger
language plpgsql security definer set search_path = public, privado as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  if coalesce(current_setting('escolheaqui.restaurando', true), '') <> '1' then
    insert into identidades_historico (negocio_id, dados) values (old.negocio_id, to_jsonb(old));
    delete from identidades_historico
      where negocio_id = old.negocio_id
        and id not in (select id from identidades_historico where negocio_id = old.negocio_id order by id desc limit 15);
  end if;
  return new;
end $$;
revoke execute on function privado.guardar_identidade() from public, anon, authenticated;
create trigger identidades_historico_guarda before update on identidades
  for each row execute function privado.guardar_identidade();

alter table identidades enable row level security;
alter table identidades_historico enable row level security;
create policy identidades_publico on identidades for select using (privado.negocio_no_ar(negocio_id));
create policy identidades_membro on identidades for all to authenticated
  using (privado.eh_membro(negocio_id) or privado.eh_admin())
  with check (privado.eh_membro(negocio_id) or privado.eh_admin());
create policy historico_membro on identidades_historico for select to authenticated
  using (privado.eh_membro(negocio_id) or privado.eh_admin());

-- Desfazer: volta para a última versão guardada e tira ela do histórico
create or replace function public.desfazer_identidade(p_negocio uuid) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare h identidades_historico; r identidades;
begin
  if not (eh_membro(p_negocio) or eh_admin()) then raise exception 'SEM_PERMISSAO'; end if;
  select * into h from identidades_historico where negocio_id = p_negocio order by id desc limit 1;
  if not found then raise exception 'NADA_PARA_DESFAZER'; end if;
  r := jsonb_populate_record(null::identidades, h.dados);
  perform set_config('escolheaqui.restaurando', '1', true);
  update identidades set
    cor_fundo = r.cor_fundo, cor_cartao = r.cor_cartao, cor_texto = r.cor_texto,
    cor_destaque = r.cor_destaque, cor_detalhe = r.cor_detalhe,
    fonte_titulo = r.fonte_titulo, fonte_texto = r.fonte_texto,
    logo_url = r.logo_url, capa_url = r.capa_url, textura_url = r.textura_url,
    escurecer = r.escurecer, frase = r.frase, subtitulo = r.subtitulo
  where negocio_id = p_negocio returning * into r;
  perform set_config('escolheaqui.restaurando', '', true);
  delete from identidades_historico where id = h.id;
  return to_jsonb(r);
end $$;
revoke execute on function public.desfazer_identidade(uuid) from public, anon;
grant execute on function public.desfazer_identidade(uuid) to authenticated;

-- Traz o que já estava em negocios.aparencia
insert into identidades (negocio_id, fonte_titulo, logo_url, capa_url, escurecer, frase, subtitulo)
select id,
       case when aparencia->>'fonte' ~ '^[a-z0-9-]{2,40}$' then aparencia->>'fonte' end,
       nullif(aparencia->>'logo_url', ''), nullif(aparencia->>'fundo_url', ''),
       coalesce(least(80, greatest(0, (aparencia->>'escurecer')::int)), 45),
       left(nullif(aparencia->>'frase', ''), 60), left(nullif(aparencia->>'subtitulo', ''), 120)
from negocios
on conflict (negocio_id) do nothing;
