# Como acessar o Escolhe Aqui

Endereço atual: **https://escolheaqui.pages.dev** (quando houver domínio próprio, troque pelo domínio).

## Você, administrador da plataforma

1. Abra **escolheaqui.pages.dev/entrar**.
2. Entre com **thiagoifrn@gmail.com** e a senha que você criou no Supabase (Authentication > Users).
3. Você cai em **/plataforma**. Ali você:
   - vê todos os negócios, com link, segmento, WhatsApp e vencimento;
   - muda a situação de cada um: **Teste grátis**, **Ativo** ou **Suspenso** (suspenso tira a página do ar sem apagar nada);
   - abre a página pública (**Ver página**) ou o painel do negócio (**Abrir painel**), para dar suporte;
   - gera um **Novo convite** quando o dono perdeu o link ou ele venceu.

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
3. Cai direto no **painel** (`/painel`), na **Agenda**:
   - os horários aparecem por dia; os que esperam confirmação ficam com borda tracejada;
   - **Confirmar** marca o horário como confirmado;
   - **Avisar no WhatsApp** abre a conversa com o cliente com a mensagem pronta;
   - **Cancelar** (pede confirmação) libera o horário para outra pessoa;
   - **Marcar como atendido** aparece depois que o horário passou.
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

Cadastro de serviços, preços, profissionais, horários de trabalho e aparência pelo próprio dono.
Por enquanto, esses ajustes são feitos pelo admin (pelo Supabase ou pedindo ao Claude).
