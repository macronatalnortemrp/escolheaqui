-- Só para testes locais: imita o que o Supabase já tem (schema auth, papéis anon e authenticated).
-- NÃO rode isto no Supabase de verdade.
create schema if not exists auth;
create schema if not exists extensions;
alter role postgres set search_path = "$user", public, extensions;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
