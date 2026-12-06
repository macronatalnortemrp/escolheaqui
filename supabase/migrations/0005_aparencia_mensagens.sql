-- 0005_aparencia_mensagens.sql
-- Mensagens de WhatsApp personalizadas, WhatsApp de suporte da plataforma e imagens (logo e fundo) no Storage.

-- Textos que o dono manda para o cliente: {"confirmacao": "...", "agradecimento": "..."}. Vazio = texto padrão.
alter table negocios add column if not exists mensagens jsonb not null default '{}';

-- Configuração única da plataforma (uma linha só). O dono lê para o botão "Pedir troca do link".
create table if not exists plataforma_config (
  id                boolean primary key default true check (id),
  whatsapp_suporte  text check (whatsapp_suporte ~ '^55[0-9]{10,11}$')
);
insert into plataforma_config default values on conflict do nothing;
alter table plataforma_config enable row level security;
create policy config_leitura on plataforma_config for select to authenticated using (true);
create policy config_admin   on plataforma_config for update to authenticated
  using (privado.eh_admin()) with check (privado.eh_admin());

-- Imagens: bucket público "midia", uma pasta por negócio (<negocio_id>/logo-....webp).
-- Leitura é pública pela URL; gravar, trocar e apagar só o membro do negócio ou o admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('midia', 'midia', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function privado.pode_mexer_na_pasta(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public, privado as $$
declare v_pasta text := split_part(p_nome, '/', 1);
begin
  if v_pasta !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return eh_admin() or eh_membro(v_pasta::uuid);
end $$;
revoke execute on function privado.pode_mexer_na_pasta(text) from public, anon;
grant execute on function privado.pode_mexer_na_pasta(text) to authenticated;

create policy midia_ver     on storage.objects for select to authenticated
  using (bucket_id = 'midia' and privado.pode_mexer_na_pasta(name));
create policy midia_enviar  on storage.objects for insert to authenticated
  with check (bucket_id = 'midia' and privado.pode_mexer_na_pasta(name));
create policy midia_trocar  on storage.objects for update to authenticated
  using (bucket_id = 'midia' and privado.pode_mexer_na_pasta(name))
  with check (bucket_id = 'midia' and privado.pode_mexer_na_pasta(name));
create policy midia_apagar  on storage.objects for delete to authenticated
  using (bucket_id = 'midia' and privado.pode_mexer_na_pasta(name));
