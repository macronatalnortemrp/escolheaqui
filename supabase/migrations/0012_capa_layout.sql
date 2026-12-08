-- 0012_capa_layout.sql
-- Posição da logo e do bloco de informações dentro da capa, e o enquadramento da foto de capa.
-- Formato: {"logo": {"x": 0-100, "y": 0-100}, "info": {...}, "foto": {...}}; nulo = posição padrão.
-- O Desfazer passa a restaurar esta coluna também.

alter table identidades add column if not exists capa_layout jsonb
  check (capa_layout is null or (jsonb_typeof(capa_layout) = 'object' and length(capa_layout::text) <= 300));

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
    escurecer = r.escurecer, frase = r.frase, subtitulo = r.subtitulo,
    capa_layout = r.capa_layout
  where negocio_id = p_negocio returning * into r;
  perform set_config('escolheaqui.restaurando', '', true);
  delete from identidades_historico where id = h.id;
  return to_jsonb(r);
end $$;
revoke execute on function public.desfazer_identidade(uuid) from public, anon;
