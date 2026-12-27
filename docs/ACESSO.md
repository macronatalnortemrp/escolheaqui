# Como acessar o Escolhe Aqui

Endereço atual: **https://escolheaqui.pages.dev** (quando houver domínio próprio, troque pelo domínio).

## Você, administrador da plataforma

1. Abra **escolheaqui.pages.dev/entrar**.
2. Entre com **th****n@gmail.com** e a senha que você criou no Supabase (Authentication > Users).
3. Você cai em **/plataforma**. Ali você:
   - vê todos os negócios, com link, segmento, WhatsApp e vencimento;
   - muda a situação de cada um: **Teste grátis**, **Ativo** ou **Suspenso** (suspenso tira a página do ar sem apagar nada);
   - **Desativar**: para o cliente que saiu. A página sai do ar, o negócio vai para o filtro **Desativados** com a data,
     e todos os dados ficam guardados. **Reativar** devolve tudo como estava;
   - abre a página pública (**Ver página**) ou **Entrar como dono** (veja abaixo);
   - gera um **Novo convite** quando o dono perdeu o link ou ele venceu;
   - gera um link de **Senha nova** quando o dono esqueceu a senha (vale 1 hora, uso único; mande pelo WhatsApp);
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

## Quem se cadastra sozinho pelo site

Na página inicial, a pessoa monta a página, toca em **Criar minha página grátis**, escolhe o link e a senha e já entra no painel.
Você não precisa fazer nada: ela aparece em **/plataforma** com a marca **Veio do site**.

- O teste dura **45 dias**. Nos últimos 10, o painel dela avisa e o botão abre o seu WhatsApp.
- Quando o teste acaba, a página sai do ar e mostra **Voltamos em breve**. Nada é apagado.
- Recebeu o pagamento? Em **/plataforma**, toque em **Ativar plano**: a página volta na hora, paga por 1 mês.
  Nos meses seguintes, toque em **Recebi mais 1 mês**.
- Plano ativo com pagamento vencido **não** sai do ar sozinho: aparece como **Pagamento vencido**, e você decide.
- Cortesia (cliente que usa de graça): em **Entrar como dono > Ajustes > Meu negócio**, deixe a situação **Ativo** e o
  **Vencimento** vazio. Aparece como **Cortesia** e nunca vence.
- Os filtros **Acabando** e **Pausados** mostram quem vale a pena chamar.
- O mesmo WhatsApp ou e-mail não cria duas páginas.

## Cadastrar um cliente novo (dono de negócio)

1. Em **/plataforma**, preencha **Novo negócio**: nome, link da página (é gerado sozinho a partir do nome),
   WhatsApp do dono e segmento.
2. Clique em **Criar negócio e gerar convite**. O negócio nasce em teste grátis por 45 dias, já com os
   serviços modelo do segmento.
3. Aparece o **convite**. Toque em **Mandar no WhatsApp do dono**: a mensagem já vai pronta com o link.
   Ou use **Copiar link** e mande por onde preferir.

O link do convite vale **7 dias** e só pode ser usado **uma vez**.

### Importar uma loja já montada
1. Em **/plataforma**, no cartão **Importar loja**, escolha o arquivo da loja (termina em `.json`).
2. Confira o resumo, o link e o WhatsApp. Itens sem preço entram desligados e aparecem listados no aviso.
3. Toque em **Criar a loja** e deixe a tela aberta até terminar. Se algo falhar, nada fica pela metade.
4. Use **Ver a página** para mostrar ao dono e **Entrar como dono** para ajustar. O convite só precisa ser mandado quando ele aceitar.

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
  Em Editar, **Foto de exemplo (opcional)**: a foto aparece pequena no serviço e o cliente toca para ver grande. Sem foto, o serviço aparece como sempre.

**Equipe e horários**: profissionais e seus dias e horários de trabalho, com pausa opcional.
Em cada pessoa, marque os **serviços que ela faz** (todos marcados = faz todos, inclusive os novos); na página, quem não faz o
serviço escolhido não aparece. Mais abaixo, **Folgas e feriados**: dia inteiro ou só algumas horas, de uma pessoa ou do
negócio todo. A página para de oferecer esses horários; o que já estava marcado continua, e o painel avisa quantos são.
Quando só uma pessoa atende, o cliente não precisa escolher e o nome dela entra sozinho nos horários e nas mensagens.

**Faturamento**: Hoje, 7 dias, Este mês, Este ano ou um período escolhido.
   - faturado (com a comparação com o período anterior), a receber dos horários marcados, atendimentos e ticket médio,
     clientes que voltaram (reconhecidas pelo telefone), faltas e cancelamentos, avulsos;
   - gráfico por hora, dia, semana ou mês com a linha do período anterior (toque numa barra para ver o valor);
   - serviços que mais faturaram, dias mais cheios, horários mais procurados e, com mais de uma pessoa, o faturamento por profissional.
   - Conta todo horário que já passou, menos cancelados e faltas, mais os avulsos. O valor é o do serviço, ou o ajustado.

**Ajustes**
   - **Aparência**: a identidade visual do cliente, guardada na tabela `identidades` (uma linha por negócio).
     - **Cores pela imagem**: com logo ou foto da capa enviada, a imagem aparece em Cores (com as duas, escolha
       "Da logo" ou "Da foto da capa"). **Montar cores pela logo/foto** sugere as 5 cores; **Pegar da imagem** ao lado
       de cada cor + um toque na imagem pega a cor exata daquele ponto.
     - **Posicionar logo e textos**: na prévia, arraste a logo e o bloco de informações dentro da capa e salve.
       A foto da capa aparece sempre inteira (a capa segue a proporção da foto).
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

## Painel da loja e da lanchonete

O menu muda: **Pedidos**, **Produtos** (na lanchonete, **Cardápio**), **Faturamento** e **Ajustes**.

**Pedidos**: os que estão em andamento, do mais antigo para o mais novo (fila de preparo), e os entregues e cancelados
dos últimos 30 dias. A tela se atualiza sozinha a cada 30 segundos. Cada pedido tem um botão para o próximo passo:
**Começar a preparar** (ou separar), **Marcar como pronto**, **Saiu para entrega** ou **Cliente retirou**, **Foi entregue**.
**Avisar no WhatsApp** abre a conversa com o cliente e uma mensagem pronta para aquele passo.
**Cancelar** pede confirmação, devolve as peças ao estoque e não tem volta.

**Produtos / Cardápio**:
   - **Categorias**: viram as seções da página, na ordem escolhida (setas). Apagar uma categoria manda os itens para "Outros".
   - **Novo produto**: nome, descrição, categoria, preço e preço promocional (aparece riscado na página).
     Depois de criar, aparecem:
     - **Fotos** (até 8; a primeira é a capa; setas para ordenar);
     - **Cores, tamanhos e estoque**: digite as cores e os tamanhos separados por vírgula e toque em
       **Adicionar combinações**. Estoque vazio = nunca esgota; com número, cada pedido desconta e no zero a opção fica riscada.
       **+ R$** cobra a mais por uma opção (ex.: GG, pizza grande);
     - **Opções e adicionais**: grupos como "Ponto da carne" (obrigatório, escolhe 1) e "Adicionais" (até 5, com preço).
   - Cada item liga e desliga sem apagar; as setas mudam a ordem.

**Ajustes > Entrega e pagamento**: retirada no local, entrega (taxa, tempo estimado e taxas por bairro),
formas de pagamento e a chave Pix. Com o nome e a cidade do Pix, o cliente recebe o **Pix copia e cola** com o valor do pedido.

**Como o cliente pede**: escolhe os itens, abre a sacola, escolhe retirada ou entrega (bairro e endereço), pagamento
(troco, se for dinheiro), nome e WhatsApp e toca em **Fazer pedido**. O pedido é gravado e aparece o botão
**Enviar pedido no WhatsApp**, com tudo escrito. Nome, telefone e endereço ficam lembrados no aparelho do cliente.

**Faturamento**: os mesmos períodos da agenda. Todo pedido que não foi cancelado conta como venda, pelo total com a
taxa de entrega, mesmo que o dono esqueça de marcar Entregue (esses aparecem em **Em andamento**). Mostra pedidos,
ticket médio, itens vendidos, entregas e retiradas, clientes que voltaram, cancelados, o gráfico comparando com o
período anterior, o que mais saiu, como pagaram, bairros que mais pedem, dias e horários de pico.

## Comandas e pedidos na mesa (lanchonete)

Para quem atende gente na loja. Começa desligado: quem só faz entrega não vê nada diferente.

**Ligar**: em **Ajustes > Pedidos na mesa**, ligue **Usar comandas** e salve. O menu ganha **Comandas**. Na mesma tela o dono escolhe:
- se o cliente também pede pelo **QR code** ou só a equipe lança;
- o que identifica a comanda: **Mesa**, **Objeto** (o número fica no porta-guardanapo ou na plaquinha) ou **Só o nome**;
- se o pedido do QR code espera ele aceitar ou entra direto;
- se o cliente paga **no final** ou **na hora do pedido**.

**Lançar**: em **Comandas**, toque em **Nova comanda**, escolha o número (ou digite só o nome) e os itens. Mesa já aberta soma na mesma conta.

**Corrigir**: abra a comanda para lançar mais, tirar item, mudar de mesa ou de nome, juntar com outra ou cancelar.

**Fechar a conta**: escolha Pix, Cartão ou Dinheiro. No Pix, a tela mostra um QR code com o valor, se a chave, o nome e a cidade estiverem
em **Entrega e pagamento**. A venda entra no faturamento nessa hora. Fechou por engano? **Reabrir** fica em **Fechadas hoje**.

**Fila**: em **Pedidos**, os da mesa aparecem junto com os de entrega, por ordem de chegada, com o tempo de espera. O pedido do QR code aparece
como **Falta aceitar**. **Avisar com som** toca quando chega pedido novo, com a tela Pedidos aberta.

**QR codes**: em **Ajustes > Pedidos na mesa > Imprimir os QR codes**, escolha adesivo (8 x 6 cm) ou plaquinha (9 x 13 cm). Imprima em A4, no
tamanho 100%. Nada precisa ser pregado na mesa. Se o link da página mudar, imprima de novo.

O garçom usa o mesmo login do dono, então também vê o faturamento. Pedido na mesa não conta carimbo no cartão fidelidade.

## Cartão fidelidade (os 4 segmentos)

Em **Ajustes > Fidelidade**, o dono liga o programa e escolhe quantas visitas, pedidos ou compras valem um prêmio, o prêmio
(item grátis, desconto em % ou em R$) e o prazo para usar.

- **Conta sozinho** quando o dono toca em **Marcar como atendido**, marca o pedido como entregue ou registra um atendimento
  avulso com o WhatsApp do cliente. Horário que só passou, sem confirmar, não conta. Desfazer a confirmação tira a contagem.
- **O cliente vê quantos faltam** pelo link do cartão, que vai junto na mensagem de WhatsApp do dono. O link é só dele.
- **Prêmio**: aparece na hora de marcar ou pedir, para quem abriu o link do cartão. No balcão, o dono usa em **Fidelidade > Clientes**.
  "Grátis" funciona como crédito até o preço do item: se o cliente escolher algo mais caro, paga a diferença. Taxa de entrega não entra.
- Em **Clientes**, dá para começar um cartão com a contagem que o cliente já tinha no papel.

## Esqueci minha senha

Em **/entrar**, o dono toca em **Esqueci minha senha** e digita o e-mail: chega um link para criar a senha nova em
**/nova-senha**. Se o e-mail não chegar, o botão **Falar com o suporte** abre o seu WhatsApp, e você manda o link pelo
botão **Senha nova** em /plataforma.
