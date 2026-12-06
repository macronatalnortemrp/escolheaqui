# Escolhe Aqui

Plataforma de pedidos e agendamentos que entrega tudo no WhatsApp do dono.
Cada negócio tem seu endereço: **escolheaqui.com.br/nome-do-negocio**
(ex.: escolheaqui.com.br/studio-iris, escolheaqui.com.br/chapa-quente).

Base do sistema: banco de dados no Supabase, lógica das mensagens, temas dos 4 segmentos
(moda, comida, barbearia, beleza) e os primeiros componentes em React.

## O que já está pronto

| Parte | Onde | Testado |
| --- | --- | --- |
| Tabelas, multi-negócio, segmentos | `supabase/migrations/0001_estrutura.sql` | Sim, Postgres local |
| Segurança (RLS): cada dono só vê o próprio negócio | `supabase/migrations/0002_seguranca.sql` | Sim |
| Funções: horários livres, criar pedido, criar agendamento, criar negócio, aceitar convite | `supabase/migrations/0003_funcoes.sql` | Sim |
| Trava contra dois clientes no mesmo horário | restrição `agendamento_sem_conflito` | Sim |
| Moldes dos 4 segmentos | `supabase/seed.sql` | Sim |
| Funções auxiliares fora da API pública | `supabase/migrations/0004_funcoes_privadas.sql` | Sim |
| Mensagens do WhatsApp, link wa.me, Pix copia e cola, formatação | `src/lib/` | Sim, 7 testes |
| Temas em CSS (cores, fontes, cantos) | `src/temas/temas.css` | Visual conferido |
| Componentes: Escolha, GrupoOpcoes, Quantidade, BarraFlutuante, Talão, CartaoHorario, BotaoWhatsApp | `src/componentes/` | Visual conferido |

Testes do banco que passam hoje: visitante não vê pedidos nem convites; horários respeitam
almoço e fim do expediente; horário ocupado é recusado (inclusive sobreposição parcial);
"qualquer profissional" escolhe quem está livre; preço enviado pelo navegador é ignorado;
opção obrigatória é exigida; taxa por bairro; preço promocional; estoque baixa e barra a venda;
dono aceita convite, vê só os dados dele, muda a aparência, mas não muda o próprio plano;
admin cria e suspende negócio; negócio suspenso sai do ar.

## Rotas do site

| Endereço | O que abre |
| --- | --- |
| `/` | Início da plataforma (provisório) |
| `/demo` | Vitrine dos componentes nos 4 temas |
| `/<slug>` | Página do negócio. Agendamento já funciona (ex.: `/studio-iris`); pedidos em construção |
| `/entrar` | Login do admin e dos donos |
| `/plataforma` | Painel do admin: negócios, situação e convites |
| `/painel` | Painel do dono: agenda, serviços, equipe e horários, dados do negócio |
| `/convite/<código>` | O dono cria a conta pelo convite |

O passo a passo de acesso do admin e dos donos está em **ACESSO.md**.

A criação da conta do dono roda na função `supabase/functions/convite` (Edge Function, já publicada no Supabase).

O arquivo `public/_redirects` faz a hospedagem entregar o `index.html` para qualquer endereço,
e o próprio site decide o que mostrar.

## Publicar na Cloudflare Pages

1. dash.cloudflare.com > **Workers & Pages** > **Create** > **Pages** > **Connect to Git** e escolha `escolheaqui`.
2. **Framework preset:** Vite (ou nenhum). **Build command:** `npm run build`. **Build output directory:** `dist`.
3. **Environment variables:** `VITE_SUPABASE_URL` = `https://polmtlpqorexjvwicxxf.supabase.co` e
   `VITE_SUPABASE_ANON_KEY` = a chave *publishable* do Supabase (Project Settings > API Keys).
   Essa chave é pública por natureza: quem protege os dados são as regras de RLS do banco.
4. **Save and Deploy.** Cada push na branch `main` publica de novo sozinho.

## Como rodar

Precisa do Node.js 20 ou mais novo.

```bash
npm install
cp .env.example .env.local   # e preencha com os dados do Supabase
npm run dev                  # abre a vitrine dos componentes em http://localhost:5173
npm test                     # testes da lógica (mensagens, Pix, formatação)
npm run db:testar            # testes do banco (precisa do PostgreSQL instalado na máquina)
```

## Projeto no ar

- Supabase: projeto `escolheaqui`, região São Paulo, URL `https://polmtlpqorexjvwicxxf.supabase.co`
  (migrações 0001 a 0004 e seed já aplicados; negócio de demonstração `studio-iris`).
- A chave pública (publishable) fica no painel do Supabase em Project Settings > API Keys.

## Como montar o banco no Supabase (projeto novo)

1. Crie um projeto em supabase.com (o plano gratuito serve para começar).
2. No **SQL Editor**, rode os arquivos nesta ordem: `0001_estrutura.sql`, `0002_seguranca.sql`,
   `0003_funcoes.sql`, `0004_funcoes_privadas.sql` e depois `seed.sql`. **Não** rode nada da pasta `supabase/testes/`
   no Supabase: ela só imita o Supabase para testes locais.
3. Crie a sua conta em **Authentication > Users** e copie o seu id (UUID).
4. Torne-se admin da plataforma:
   ```sql
   insert into admins_plataforma (usuario_id) values ('SEU-UUID-AQUI');
   ```
5. Crie o primeiro cliente (logado como admin, pelo site, ou direto no SQL Editor):
   ```sql
   select _criar_negocio('Studio Íris', 'studio-iris', '(84) 96666-3333', 'manicure');
   ```
   A resposta traz o `convite`: é o código de primeiro acesso do dono.
6. Em **Project Settings > API**, copie a URL e a chave `anon` para o `.env.local`.

## Regras importantes do projeto

- **Dinheiro sempre em centavos** (inteiro). R$ 89,90 = `8990`.
- **Pedidos e agendamentos só entram pelas funções** `criar_pedido` e `criar_agendamento`.
  O banco recalcula preços e confere horários. A mensagem do WhatsApp é montada com o que
  a função devolveu, nunca com os valores da tela.
- **O botão do WhatsApp é um link de verdade** (`<a target="_blank">`), não `window.open`,
  porque vários navegadores e apps bloqueiam janelas abertas por script.
- **Componentes não usam cores fixas**, só as variáveis do tema. Um segmento novo é um
  bloco novo em `temas.css` mais uma linha em `segmentos`.
- Endereços reservados (não podem ser usados por clientes): painel, plataforma, admin, login,
  entrar, sair, cadastro, conta, api, app, www, ajuda, suporte, planos, precos, termos,
  privacidade, blog, convite. A lista fica na tabela `negocios` (0001_estrutura.sql).
- Horários são gravados em UTC e mostrados no fuso do negócio (`negocios.fuso`).

## Próximos passos

1. Página pública de pedidos (loja e lanchonete). A de agendamento já está pronta.
2. Painel do dono: agenda ou pedidos, cadastro de serviços e produtos, aparência.
3. Painel da plataforma: lista de negócios e criação com convite.
4. Upload de fotos no Supabase Storage, com compressão para WebP no navegador.
5. Publicar (Vercel ou Cloudflare Pages) no domínio escolheaqui.com.br.

## Git

Este projeto ainda **não** tem repositório. Quando for subir no seu GitHub:

```bash
git init
git add .
git commit -m "Base do projeto"
git remote add origin git@github.com:SEU-USUARIO/SEU-REPO.git
git push -u origin main
```
