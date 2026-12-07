# Status (7/12/2026)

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

## Pela metade
- Fase 2: faturamento de pedidos pronto no PR; a migração 0010 precisa ser aplicada no Supabase antes do merge.
- As migrações 0008 (pedidos) e 0009 (desativar negócio) já estão aplicadas no Supabase.
- Plataforma: botão Desativar e filtro Desativados (cliente que saiu, dados guardados, Reativar).

## Problemas conhecidos
- Os dois últimos deploys (identidade visual e faturamento) não foram conferidos no painel da Cloudflare
  (o navegador estava fora); o envio ao GitHub foi feito.
- As telas novas foram testadas só em navegador simulado (Supabase de mentira). Falta testar no site real:
  - envio de imagem para o Storage;
  - conta-gotas;
  - "Pegar da logo" com imagem do Storage (depende de CORS para ler pixels no canvas);
  - faturamento com dados reais.
- "Montar cores pela logo" tende a sugerir um detalhe apagado em logos com dourado em degradê; o dono corrige com "Pegar da logo".
- Não há "esqueci minha senha": o admin troca a senha no Supabase (Authentication > Users).
- Coluna antiga `negocios.aparencia` continua no banco, mas não é mais usada (a identidade está em `identidades`).
- Restam agendamentos de teste antigos no banco real (já foi oferecido apagar; não foi feito).

## Próximos passos (prioridade)
1. Testar a Fase 1 (pedidos) e a Fase 2 (faturamento de pedidos) no site real.
2. Fase 3: "esqueci minha senha", quais serviços cada profissional faz, folgas e feriados.
3. Fase 4 (decisões): cobrança dos clientes, domínio próprio, upload de fonte paga.

## Dúvidas em aberto
- Como cobrar o cliente (plano, preço, renovação): o sistema só guarda situação e vencimento, sem cobrança.
- Domínio próprio (escolheaqui.com.br): adiado; hoje é escolheaqui.pages.dev.
- Upload de fonte paga (arquivo próprio do cliente): citado como possível, não decidido.
- Folgas e feriados por profissional, e quais serviços cada profissional faz: na Fase 3.
- Personalização como serviço pago do admin: citado pelo usuário; o sistema permite, a cobrança não existe.
