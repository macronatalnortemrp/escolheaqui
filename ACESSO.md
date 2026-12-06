# Como acessar o Escolhe Aqui

Endereço atual: **https://escolheaqui.pages.dev** (quando houver domínio próprio, troque pelo domínio).

## Você, administrador da plataforma

1. Abra **escolheaqui.pages.dev/entrar**.
2. Entre com **thiagoifrn@gmail.com** e a senha que você criou no Supabase (Authentication > Users).
3. Você cai em **/plataforma**. Ali você:
   - vê todos os negócios, com link, segmento, WhatsApp e vencimento;
   - muda a situação de cada um: **Teste grátis**, **Ativo** ou **Suspenso** (suspenso tira a página do ar sem apagar nada);
   - abre a página pública (**Ver página**) ou **Entrar como dono** (veja abaixo);
   - gera um **Novo convite** quando o dono perdeu o link ou ele venceu.

### Entrar como dono

Em **/plataforma**, toque em **Entrar como dono** no negócio do cliente. Abre o painel dele, com uma faixa azul
no topo lembrando que você está mexendo no negócio de outra pessoa. Ali você faz tudo o que o dono faz
(agenda, serviços, equipe e horários, dados do negócio) e, na aba **Meu negócio**, aparece um quadro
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
3. Cai direto no **painel** (`/painel`). As abas ficam logo abaixo do nome do negócio.

**Agenda**
   - os horários aparecem por dia; os que esperam confirmação ficam com borda tracejada;
   - **Confirmar** marca o horário como confirmado;
   - **Avisar no WhatsApp** abre a conversa com o cliente com a mensagem pronta;
   - **Cancelar** (pede confirmação) libera o horário para outra pessoa;
   - **Marcar como atendido** aparece depois que o horário passou.

**Serviços**: editar nome, descrição, preço e duração; criar serviço novo; ligar ou desligar
(desligado some da página, mas continua nos agendamentos antigos).

**Equipe e horários**: adicionar profissional; marcar os dias de trabalho de cada um, com início, fim e uma
pausa opcional (almoço); o botão **Usar o horário de segunda nos outros dias marcados** poupa digitação;
tirar alguém da agenda sem apagar (férias, saiu da equipe). O cliente só consegue reservar dentro desses horários.

**Meu negócio**: nome, WhatsApp que recebe os pedidos, endereço, frase de capa e o texto abaixo dela.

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

Cores, fotos e logo (aparência), folgas e feriados, e quais serviços cada profissional faz
(hoje todos fazem todos). A página de pedidos (loja e lanchonete) é a próxima etapa.
