# Escolhe Aqui

Plataforma multi-negócio: cada cliente da plataforma tem uma página (`escolheaqui.pages.dev/<slug>`) onde o consumidor
escolhe produtos ou serviços, e o pedido ou agendamento chega pronto no WhatsApp do dono.
Público: pequenos negócios de 4 segmentos: vitrine (moda), lanchonete (comida), barbearia e beleza (manicure).
Dois papéis: admin da plataforma (o dono do projeto) e dono do negócio (cliente pagante).

## Stack
- React 19.1 + TypeScript 5.8 + Vite 7 (`@vitejs/plugin-react` 4.6). Sem router, sem framework de CSS, sem biblioteca de gráfico. `qrcode-generator` só é baixado quando há QR code na tela.
- `@supabase/supabase-js` 2.50: Postgres com RLS, Auth (e-mail e senha), Storage (bucket público `midia`), Edge Function `convite` (Deno).
- Hospedagem: Cloudflare Pages (build `npm run build`, saída `dist`), deploy automático a cada push na `main`. Sem domínio próprio por enquanto.
- Testes: `node:test` via `tsx` (lógica em `src/lib`) e Postgres local descartável (banco).
- Supabase: projeto `polmtlpqorexjvwicxxf` (São Paulo). Repositório: `macronatalnortemrp/escolheaqui`.

## Estrutura
```
docs/                        STATUS.md, ACESSO.md e imagens/ (material para clientes)
public/                      _redirects ("/" abre a landing, o resto cai no index.html), icone.svg e compartilhar.jpg (prévia do link)
escolheaqui.html             landing (página inicial), servida em "/" por public/_redirects
src/landing/                 landing sem React: exemplos, personalização, animações e estilo
src/App.tsx                  rotas por pathname: /demo, /entrar, /cadastro, /plataforma, /painel, /convite/<token>, /nova-senha, /<slug>
src/Demo.tsx                 vitrine dos componentes nos 4 temas
src/lib/                     lógica pura e acesso ao banco (com testes em lib.test.ts)
src/componentes/             peças da página pública e do painel
src/temas/temas.css          variáveis CSS dos 4 temas (data-tema)
src/paginas/                 Agendamento e Loja (públicas), Entrar, Convite, Plataforma (admin), Painel (dono)
src/paginas/painel/          abas do painel: Agenda, Serviços, Equipe (agendamento); Pedidos, Produtos/Cardápio, Entrega e pagamento (pedidos);
                             Faturamento, Ajustes, Fidelidade, Aparência, Mensagens, Meu negócio; na lanchonete, também Comandas e Pedidos na mesa
supabase/migrations/         0001 a 0015, aplicadas em ordem
supabase/seed.sql            segmentos e itens-modelo
supabase/functions/convite/  cria a conta do dono a partir do convite
supabase/functions/cadastro/ cria conta e negócio de quem se cadastra pelo site
supabase/functions/senha/    admin gera link de senha nova para o dono (mandado pelo WhatsApp)
supabase/testes/             simulação mínima do Supabase + testes SQL
scripts/testar-banco.sh      sobe Postgres local, aplica migrações e roda os testes
```

## Decisões já tomadas
- Multi-tenant por `negocio_id` em toda tabela + RLS: cada dono só enxerga o próprio negócio.
- Dinheiro em centavos (int): evita erro de arredondamento.
- Horários gravados em UTC e mostrados no fuso do negócio (`fuso`, padrão America/Fortaleza).
- Preço recalculado no servidor (`criar_pedido`, `criar_agendamento`): o navegador não define valor.
- Restrição de exclusão `agendamento_sem_conflito` (btree_gist): o banco impede dois clientes no mesmo horário.
- Funções auxiliares no schema `privado` (fora da API pública); RPCs públicas são `security definer` com checagem própria.
- Campos só do admin (slug, status, vence_em, segmento, tema, módulos, recursos) protegidos por trigger: o dono não troca o link.
- Dono entra por convite (link de 7 dias, uso único); a conta nasce já confirmada pela Edge Function: sem e-mail de confirmação.
- Admin age como dono via `/painel?negocio=<id>` ("Entrar como dono"), com faixa azul de aviso.
- Botão de WhatsApp é um `<a href=wa.me>` real (sem `window.open`), e a reserva é gravada antes de abrir o WhatsApp.
- Identidade visual de cada cliente em tabela própria (`identidades`): 5 cores, 2 fontes, logo, capa, textura, textos; histórico de 15 versões para Desfazer.
- Fontes: lista fechada de 41 de título e 9 de texto do Google Fonts, carregadas sob demanda; sugeridas por segmento.
- Cor do texto sobre botões escolhida automaticamente por contraste; o painel avisa antes de salvar cores ilegíveis.
- Imagens reduzidas no aparelho (WebP) antes de subir ao Storage: página leve e Storage gratuito dura.
- Faturamento: horário que passou conta sozinho como realizado, menos cancelado e `faltou`; avulsos somam; valor = `valor_cobrado_centavos` ou o preço.
- Faturamento de pedidos (`faturamento_pedidos`): todo pedido não cancelado conta como venda pelo total com taxa, mesmo sem marcar entregue; os não concluídos aparecem em "Em andamento".
- Serviços por profissional em `profissional_servicos`: sem nenhuma linha = faz todos (marcar todos no painel apaga as linhas). A página só mostra quem faz todos os serviços escolhidos.
- Folgas e feriados em `bloqueios` (profissional nulo = negócio todo), criados pela RPC `criar_bloqueio` com datas no fuso do negócio; horários já marcados continuam e o painel avisa quantos são. `dias_fechados` marca o dia como fechado na página.
- Senha esquecida: e-mail do Supabase (`resetPasswordForEmail`) leva a `/nova-senha`; sem SMTP próprio o e-mail não chega a qualquer endereço, então há o WhatsApp do suporte e o botão "Senha nova" do admin (função `senha`, link de 1 hora).
- Gráficos em SVG próprio (sem dependência). Menu do painel embaixo no celular, em cima no computador.
- Mensagens do dono ao cliente (confirmação e agradecimento) personalizáveis com variáveis `{cliente}`, `{dia}` etc.; vazio = texto padrão.
- Pedidos: sacola guardada no aparelho (`localStorage`), preço final do banco; o pedido guarda o id da variação e cancelar devolve o estoque (pedido cancelado não volta).
- Entrega em `negocios.entrega` (jsonb: retirada, entrega, taxa padrão, taxas por bairro, tempo); Pix copia e cola montado no navegador com chave, nome e cidade.
- Negócio desativado (status `desativado`, com `desativado_em`): cliente que saiu; página fora do ar, some da lista principal da plataforma, dados guardados para reativar.
- Textos que mudam por segmento (frase da capa, título da lista, botão, itens de exemplo da prévia) ficam só em `src/lib/segmentos.ts`.
- Capa: a foto nunca é cortada (a capa segue a proporção da foto, entre 4 x 5 e 16 x 9, e o que sobra é a própria foto desfocada); sem foto, 6 x 5; no máximo 65% da altura da tela. Logo e bloco de informações arrastáveis no painel, salvos em % em `identidades.capa_layout`; o título diminui sozinho se não couber. Cores podem ser pegas da logo ou da foto da capa.
- Foto de exemplo do serviço (opcional, uma por serviço) na tabela `fotos`, como nos produtos: miniatura no cartão e foto grande ao tocar; sem foto, o cartão fica como sempre.
- Fidelidade (0013): programa opcional por negócio (`fidelidades`); carimbo só nasce quando o dono confirma (atendido, entregue, avulso com WhatsApp),
  por gatilho no banco; na meta, os carimbos viram um prêmio (`premios`, cópia da regra daquele momento). Desfazer a confirmação desfaz o carimbo.
- Cartão do cliente: o telefone digitado serve só para contar. Ver o cartão e usar o prêmio exige o link com token (`/<slug>#cartao=<token>`),
  que vai na mensagem de WhatsApp do dono e fica guardado no aparelho (`ea:cartao:<slug>`). Usar o prêmio exige também o mesmo telefone.
- Prêmio "grátis" é um crédito até o preço do item; nunca desconta taxa; um por reserva ou pedido; o que foi pago com prêmio não conta carimbo.
- Landing em HTML próprio (`escolheaqui.html`, nome já reservado como link), sem React nem Supabase: abre rápido e a prévia dela no WhatsApp não
  aparece nos links dos clientes. Texto no HTML; celulares com os temas, cores e fontes reais de `src/lib` e `src/temas`.
- Dúvidas e assinatura pelo WhatsApp do admin (`WHATSAPP_VENDAS` em `src/landing/exemplos.ts`); plano único de R$ 39,90 por mês com 45 dias grátis. O preço está
  em `escolheaqui.html` (`#preco`, dúvidas) e `src/lib/plano.ts`; os 45 dias, ali, no `description` e na migração 0014. Não escrever "o mais barato": há agendas mais baratas.
- Cadastro sozinho pelo site (0014): a montagem da landing fica em `localStorage` (`ea:montagem`) até `/cadastro`; a Edge Function `cadastro`
  cria conta e negócio (`origem = 'site'`), com itens-modelo desligados. Limites: 5 por hora por endereço de internet, 200 por dia no total,
  um negócio por e-mail e por WhatsApp, e campo isca.
- Comandas (0015, só lanchonete): o centro é a comanda (`comandas`), uma conta aberta com número, nome ou os dois; uma aberta por número. A equipe
  lança, ou o cliente pelo QR code; as escolhas do dono ficam em `atendimento_mesa` (sem linha = desligado, nada muda), que o visitante não lê.
- Pedido da mesa é um `pedidos` com `entrega = 'mesa'` e `comanda_id`, sem WhatsApp nem telefone (não conta carimbo). Só é venda depois de pago
  (`pago_em`). Pedido do QR code nasce com `aceito = false` quando o dono quer aceitar antes, e não soma na conta até lá.
- Link do QR code: `/<slug>#mesa=<n>.<código>`; o código sai de um segredo do negócio, e o número 0 é o QR code único de quem usa só o nome.
  O número mora no objeto (adesivo no porta-guardanapo ou plaquinha), nunca pregado na mesa. A conta no celular abre por token (`ea:comanda:<slug>`).
- Fechar a comanda manda o total da tela: se entrou pedido nesse meio-tempo, o banco recusa em vez de cobrar errado.
- Garçom usa o login do dono (não há acesso separado). Fora por enquanto: pagamento online, impressão na cozinha e divisão da conta.
- Importar loja (`/plataforma`, só admin): um arquivo `.json` com tudo dentro (textos, cores, cardápio ou serviços, imagens em base64) cria o
  negócio montado. Formato e conferência em `src/lib/importar.ts`; gravação em `src/lib/criarLoja.ts`, que desfaz tudo se falhar. Item sem
  preço entra desligado: preço nunca é inventado.
- Telas dentro de uma aba do painel usam `useTelas` (voltar do celular) e `definirTopo` (título no topo).
- Fim do teste: só `teste` com `vence_em` passado sai do ar (`privado.situacao_no_ar`, espelhada em `src/lib/plano.ts`); a página mostra
  "Voltamos em breve" sem falar em pagamento. Plano `ativo` vencido continua no ar até o admin suspender;
  `ativo` sem `vence_em` é cortesia (cliente que usa de graça).
- Design premium e sem "cara de IA", mobile first e bom no desktop; infraestrutura 100% gratuita.

## Convenções
- Interface em português do Brasil. Código também em português (variáveis, funções, arquivos, classes CSS).
- Componentes em PascalCase `.tsx`; imports com extensão (`./x.ts`, `./X.tsx`).
- CSS: página pública usa variáveis do tema sob `[data-tema]`; telas internas (painel, plataforma) usam o escopo `.pp`.
- Mensagens de erro dizem o que fazer; sem emoji; sem "por favor".
- Commits em português, descritivos, com linha `Co-Authored-By` do Claude.
- Nunca commitar `.env`/`.env.local`. A chave publishable do Supabase é pública; quem protege é a RLS.

## Comandos
```bash
npm install
cp .env.example .env.local      # VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev                     # http://localhost:5173
npm test                        # testes da lógica (src/lib e src/landing)
npm run db:testar               # testes do banco (precisa de PostgreSQL 15+; não roda como root)
npm run build                   # tsc --noEmit + vite build (é o que a Cloudflare roda)
```
Deploy: `git push` na `main` (Cloudflare Pages publica sozinha). Migrações novas: aplicar no Supabase (SQL Editor ou MCP) na ordem.
Documentação: `docs/STATUS.md` (andamento), `docs/ACESSO.md` (guia do admin e do dono), `docs/imagens/` (material para clientes).
