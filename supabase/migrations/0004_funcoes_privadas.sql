-- 0004_funcoes_privadas.sql
-- Funções auxiliares de segurança saem da API pública (schema privado, sem endpoint /rpc).
-- As regras de RLS continuam funcionando: elas apontam para a função, não para o nome.
create schema if not exists privado;
grant usage on schema privado to anon, authenticated;

alter function public.eh_admin() set schema privado;
alter function public.eh_membro(uuid) set schema privado;
alter function public.negocio_no_ar(uuid) set schema privado;
alter function public.proteger_campos_admin() set schema privado;

-- Quem chama eh_admin() pelo nome precisa enxergar o schema privado
alter function privado.proteger_campos_admin() set search_path = public, privado;
alter function public.criar_negocio(text, text, text, text, text, date) set search_path = public, privado;

-- O gatilho não precisa ser chamável por ninguém
revoke execute on function privado.proteger_campos_admin() from public, anon, authenticated;
