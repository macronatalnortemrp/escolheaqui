# Status (6/12/2026)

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
- Testes: 19 de lógica (`npm test`) e os testes SQL (`npm run db:testar`) passando.
- Imagem de passo a passo para o cliente: `docs/imagens/passo-a-passo-cliente.png` (fonte em HTML ao lado).

## Pela metade
- Página de pedidos (loja e lanchonete): as tabelas e a função `criar_pedido` existem e têm testes.
  Já existem os componentes Escolha, GrupoOpcoes, Quantidade e Talão, e o Pix copia e cola.
  Falta a página pública: hoje `/<slug>` de negócio de pedidos mostra "pedidos quase pronta".
  No painel, a aba Pedidos é só um aviso.
- O cadastro de produtos no painel não existe (a aba Serviços é só para agendamento).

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
1. Conferir no site real: deploy, Aparência da Samara (logo, cores, fontes, textura), Faturamento.
2. Página pública de pedidos (loja e lanchonete) + cadastro de produtos no painel + aba Pedidos.
3. Faturamento de pedidos (a aba já está no menu dos negócios de pedidos).
4. "Esqueci minha senha" para o dono.

## Dúvidas em aberto
- Como cobrar o cliente (plano, preço, renovação): o sistema só guarda situação e vencimento, sem cobrança.
- Domínio próprio (escolheaqui.com.br): adiado; hoje é escolheaqui.pages.dev.
- Upload de fonte paga (arquivo próprio do cliente): citado como possível, não decidido.
- Folgas e feriados por profissional, e quais serviços cada profissional faz: não feitos, não decididos.
- Personalização como serviço pago do admin: citado pelo usuário; o sistema permite, a cobrança não existe.
