# Como acessar o Escolhe Aqui

Endereço atual: **https://escolheaqui.pages.dev** (quando houver domínio próprio, troque pelo domínio).

## Você, administrador da plataforma

1. Abra **escolheaqui.pages.dev/entrar**.
2. Entre com **thiagoifrn@gmail.com** e a senha que você criou no Supabase (Authentication > Users).
3. Você cai em **/plataforma**. Ali você:
   - vê todos os negócios, com link, segmento, WhatsApp e vencimento;
   - muda a situação de cada um: **Teste grátis**, **Ativo** ou **Suspenso** (suspenso tira a página do ar sem apagar nada);
   - abre a página pública (**Ver página**) ou **Entrar como dono** (veja abaixo);
   - gera um **Novo convite** quando o dono perdeu o link ou ele venceu;
   - define **Seu WhatsApp de suporte**, para onde vai o botão "Pedir troca do link" dos donos.

### Entrar como dono

Em **/plataforma**, toque em **Entrar como dono** no negócio do cliente. Abre o painel dele, com uma faixa azul
no topo lembrando que você está mexendo no negócio de outra pessoa. Ali você faz tudo o que o dono faz
(agenda, serviços, equipe e horários, dados do negócio) e, em **Ajustes > Meu negócio**, aparece um quadro
**Só o administrador vê** com três campos a mais:

- **Link da página**: troca o endereço (ex.: `/studio-iris` para `/studio-iris-natal`). O link antigo para de
  funcionar na hora; o painel avisa disso antes de salvar.
- **Situação**: teste, ativo ou suspenso.
- **Vencimento**: a data em que o plano vence.

O dono não consegue mudar esses três, nem por truque: o banco recusa.

Esqueceu a senha? No painel do Supabase, abra **Authentication > Users**, encontre o seu e-mail e use
**Send password recovery** ou defina uma senha nova.

## Cadastrar um cliente novo (dono de negócio)

1. Em **/plataforma**, preencha **Novo negócio**: nome, link da página (é gerado sozinho a partir do nome),
   WhatsApp do dono e segmento.
2. Clique em **Criar negócio e gerar convite**. O negócio nasce em teste grátis por 14 dias, já com os
   serviços modelo do segmento.
3. Aparece o **convite**. Toque em **Mandar no WhatsApp do dono**: a mensagem já vai pronta com o link.
   Ou use **Copiar link** e mande por onde preferir.

O link do convite vale **7 dias** e só pode ser usado **uma vez**.

## O dono do negócio

1. Recebe o link no WhatsApp e toca nele (`escolheaqui.pages.dev/convite/...`).
2. Preenche nome, e-mail e uma senha de pelo menos 8 caracteres e toca em **Criar meu acesso**.
   Não precisa confirmar e-mail: a conta já nasce confirmada.
3. Cai direto no **painel** (`/painel`). O menu fica embaixo no celular (em cima no computador):
   **Agenda**, **Serviços**, **Equipe**, **Faturamento** e **Ajustes**.

**Agenda**
   - no topo, a lista **Deixe sua página pronta** mostra o que falta configurar (some quando tudo está feito);
   - os horários aparecem por dia; os que esperam confirmação ficam com borda tracejada;
   - **Confirmar** marca o horário como confirmado;
   - **Avisar no WhatsApp** abre a conversa com o cliente com a mensagem de confirmação pronta; depois do
     horário o botão vira **Agradecer no WhatsApp**, com a mensagem de agradecimento;
   - **Cancelar** (pede confirmação) libera o horário enquanto ele não passou;
   - a faixa de dias começa uma semana atrás. Depois que o horário passa, ele conta sozinho como atendido, e aparecem
     **Cliente faltou** (tira do faturamento; dá para desfazer) e **Ajustar valor** (desconto ou adicional);
   - **Registrar atendimento avulso**: cliente que chegou sem agendar (serviço, valor, dia, hora e, se quiser, o nome).

**Serviços**: editar nome, descrição, preço e duração; criar serviço novo; ligar ou desligar.

**Equipe e horários**: profissionais e seus dias e horários de trabalho, com pausa opcional.
Quando só uma pessoa atende, o cliente não precisa escolher e o nome dela entra sozinho nos horários e nas mensagens.

**Faturamento**: Hoje, 7 dias, Este mês, Este ano ou um período escolhido.
   - faturado (com a comparação com o período anterior), a receber dos horários marcados, atendimentos e ticket médio,
     clientes que voltaram (reconhecidas pelo telefone), faltas e cancelamentos, avulsos;
   - gráfico por hora, dia, semana ou mês com a linha do período anterior (toque numa barra para ver o valor);
   - serviços que mais faturaram, dias mais cheios, horários mais procurados e, com mais de uma pessoa, o faturamento por profissional.
   - Conta todo horário que já passou, menos cancelados e faltas, mais os avulsos. O valor é o do serviço, ou o ajustado.

**Ajustes**
   - **Aparência**: a identidade visual do cliente, guardada na tabela `identidades` (uma linha por negócio).
     - **Logo**: depois de enviada, aparece grande para pegar cores. **Montar cores pela logo** sugere as 5 cores;
       **Pegar da logo** ao lado de cada cor + um toque na logo pega a cor exata daquele ponto.
     - **5 cores**: fundo da página, cartões, texto, botões e destaques, detalhes. Dá para escolher na paleta,
       digitar o código (#7A4E2D) ou usar o conta-gotas da tela (só no Chrome do computador). **Usar do tema** volta à cor padrão.
       A cor do texto dos botões é escolhida sozinha, e o painel avisa antes de salvar cores que ficam difíceis de ler.
     - **Fontes**: título (41 opções, as sugeridas para o segmento primeiro) e texto (9 opções), cada uma escrita na própria fonte.
     - **Imagens de fundo**: foto da capa (com controle para escurecer) e fundo da página inteira (textura ou foto).
     - **Frase de capa** e texto abaixo dela. A prévia mostra tudo antes de salvar.
     - **Desfazer última alteração**: guarda as 15 últimas versões; cada toque volta uma.
   - **Mensagens**: o texto de confirmação e o de agradecimento. Os botões colocam no texto o nome do cliente,
     dia, hora, serviços, quem atende, valor, endereço e nome do negócio. **Voltar ao texto padrão** desfaz.
   - **Meu negócio**: nome, WhatsApp e endereço. O **link da página** o dono só vê e copia; o botão
     **Pedir troca do link** abre o seu WhatsApp de suporte com o pedido escrito.

4. Nas próximas vezes, entra por **escolheaqui.pages.dev/entrar** com o e-mail e a senha.

Se o dono já tiver conta (por exemplo, tem dois negócios), o convite pede só a senha e liga o negócio novo à conta.

## Onde fica cada coisa

| Endereço | Quem usa |
| --- | --- |
| `/entrar` | Admin e donos |
| `/plataforma` | Só o admin |
| `/painel` | Dono (o admin abre qualquer um pela plataforma) |
| `/convite/<código>` | Dono, uma vez, para criar a conta |
| `/<link-do-negocio>` | Clientes finais (ex.: `/studio-iris`) |

## O que ainda não está no painel

Folgas e feriados, e quais serviços cada profissional faz (hoje todos fazem todos).
A página de pedidos (loja e lanchonete) é a próxima etapa.
