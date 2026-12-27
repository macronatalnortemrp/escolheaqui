# Status (24/12/2026)

## Pronto e funcionando
- Banco no Supabase com migrações 0001 a 0007 aplicadas; seed dos 4 segmentos; Edge Function `convite` publicada.
- Página pública de agendamento (`/<slug>`): serviços, atendimento em casa com taxa, profissional, dia, horários livres,
  dados do cliente, reserva no banco e envio no WhatsApp. Com uma profissional só, ela entra sozinha ("Atendimento com X").
- Login (`/entrar`), convite (`/convite/<token>`) e criação da conta do dono sem confirmação de e-mail.
- Plataforma do admin (`/plataforma`): lista de negócios, situação, novo negócio + convite, novo convite,
  "Entrar como dono", WhatsApp de suporte.
- Painel do dono (`/painel`):
  - Agenda com semana anterior, confirmar, cancelar, falta, ajustar valor, avulso, avisar e agradecer no WhatsApp,
    lista "Deixe sua página pronta".
  - Serviços, Equipe e horários.
  - Faturamento: períodos, números, gráfico, serviços, dias, horários, profissionais.
  - Ajustes: Aparência (identidade visual com Desfazer), Mensagens e Meu negócio (o link é só leitura para o dono).
- Testes: 26 de lógica (`npm test`) e os testes SQL (`npm run db:testar`) passando.
- Imagem de passo a passo para o cliente: `docs/imagens/passo-a-passo-cliente.png` (fonte em HTML ao lado).

- Pedidos (loja e lanchonete), no PR da Fase 1:
  - página pública `/<slug>`: catálogo por categoria (grade de fotos na moda, lista na lanchonete), produto com fotos,
    cor, tamanho, estoque e adicionais, sacola guardada no aparelho, retirada ou entrega com taxa por bairro,
    pagamento (Pix, cartão, dinheiro com troco), pedido gravado e envio no WhatsApp, Pix copia e cola com o valor;
  - painel: aba Pedidos (andamento, aviso ao cliente, cancelar), Produtos/Cardápio (categorias, fotos, variações,
    opções, ordem, liga/desliga) e Ajustes > Entrega e pagamento;
  - migração 0008: o pedido guarda a variação; cancelar devolve o estoque; retirada pode ser desligada.

- Fidelidade nos 4 segmentos (PR #8): programa em Ajustes, carimbo automático ao confirmar, cartão do cliente por link no WhatsApp,
  prêmio no agendamento e no pedido, lista de clientes com ajuste à mão. Antes do merge: aplicar a migração 0013, senão a agenda e os
  pedidos do painel param de carregar (leem colunas novas).

- Landing na página inicial (PR #8): apresentação, demonstração animada, personalização ao vivo, preço e botões para o WhatsApp de vendas.
  Sem migração.

- Cadastro sozinho pelo site (PR #8): `/cadastro` com o que foi montado na landing, teste de 45 dias, aviso nos últimos 10 dias,
  página pausada no fim do teste e plataforma com Ativar plano. Migração 0014 aplicada e Edge Function
  `cadastro` publicada em 24/12/2026; o cadastro foi testado com o banco real antes do merge.

- Comandas e pedidos na mesa, para lanchonete (27/12/2026): comanda por número ou nome, lançar pedido pela equipe, QR code da mesa com aceite,
  fila única com espera e aviso sonoro, fechar a conta com QR code do Pix, juntar, mudar de mesa, tirar item, reabrir, arte para imprimir e
  vendas da mesa no faturamento. Começa desligado. Migração 0015 aplicada e publicado em 27/12/2026.
  Testado no site real pelo administrador.

- Importar loja (27/12/2026): na plataforma, um arquivo pronto cria o negócio com logo, capa, cores, fontes, categorias, itens, fotos, tamanhos,
  opções, serviços e equipe, e já gera o convite. Sem migração. Testado com banco local e Storage simulado; falta testar no site real.

## Pela metade
- Indicação (chame um amigo): planejada, ainda não programada. Usa os mesmos cartões e prêmios da fidelidade.
- Fases 2 e 3 prontas no PR 2 (faturamento de pedidos; esqueci minha senha; serviços por profissional; folgas e feriados).
  Antes do merge: aplicar as migrações 0010 e 0011, publicar a Edge Function `senha` e liberar `https://escolheaqui.pages.dev/nova-senha`
  em Authentication > URL Configuration > Redirect URLs.
- As migrações 0008 (pedidos) e 0009 (desativar negócio) já estão aplicadas no Supabase.
- Plataforma: botão Desativar e filtro Desativados (cliente que saiu, dados guardados, Reativar).

- Aparência por segmento (PR #8): prévia, exemplo de fonte e frase padrão seguem o segmento; logo, bloco de
  informações e foto da capa arrastáveis; capa com proporção fixa. Antes do merge: aplicar a migração 0012 (`capa_layout`),
  senão a página pública fica sem a identidade visual até a migração entrar.

## Problemas conhecidos
- Os dois últimos deploys (identidade visual e faturamento) não foram conferidos no painel da Cloudflare
  (o navegador estava fora); o envio ao GitHub foi feito.
- As telas novas foram testadas só em navegador simulado (Supabase de mentira). Falta testar no site real:
  - envio de imagem para o Storage;
  - conta-gotas;
  - "Pegar da logo" com imagem do Storage (depende de CORS para ler pixels no canvas);
  - faturamento com dados reais.
- "Montar cores pela logo" tende a sugerir um detalhe apagado em logos com dourado em degradê; o dono corrige com "Pegar da logo".
- O e-mail de senha nova usa o envio padrão do Supabase, que só entrega para e-mails da equipe do projeto e poucas vezes
  por hora. Com o cadastro aberto isso pesa mais. Para chegar a qualquer dono, configurar um SMTP próprio (ex.: Resend ou Brevo, gratuitos). Até lá, o link vai pelo WhatsApp.
- Coluna antiga `negocios.aparencia` continua no banco, mas não é mais usada (a identidade está em `identidades`).
- Restam agendamentos de teste antigos no banco real (já foi oferecido apagar; não foi feito).

## Próximos passos (prioridade)
1. Testar as Fases 1, 2 e 3 no site real.
2. Fase 4 (decisões): cobrança dos clientes, domínio próprio, upload de fonte paga.

## Dúvidas em aberto
- Como cobrar o cliente: preço definido (R$ 39,90 por mês, 45 dias grátis) e cadastro sozinho pelo site; a cobrança e a renovação seguem manuais.
- Domínio próprio (escolheaqui.com.br): adiado; hoje é escolheaqui.pages.dev.
- Upload de fonte paga (arquivo próprio do cliente): citado como possível, não decidido.
- Personalização como serviço pago do admin: citado pelo usuário; o sistema permite, a cobrança não existe.
