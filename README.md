# Escolhe Aqui

Plataforma de pedidos e agendamentos que entrega tudo no WhatsApp do dono.
Cada negócio tem seu endereço: **escolheaqui.pages.dev/nome-do-negocio**.
Segmentos: vitrine (moda), lanchonete (comida), barbearia e beleza (manicure).

## Documentação

| Arquivo | O que tem |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | Visão técnica: stack, estrutura, decisões, convenções e comandos |
| [docs/STATUS.md](docs/STATUS.md) | O que está pronto, pela metade, problemas, próximos passos e dúvidas |
| [docs/ACESSO.md](docs/ACESSO.md) | Passo a passo do admin e do dono (entrar, cadastrar cliente, usar o painel) |
| [docs/imagens/passo-a-passo-cliente.png](docs/imagens/passo-a-passo-cliente.png) | Imagem para mandar ao cliente junto com o convite |

## Organização das pastas

```
escolheaqui/
├── CLAUDE.md                  visão técnica do projeto
├── README.md                  este arquivo
├── docs/                      status, guia de acesso e imagens de apoio
├── escolheaqui.html           página inicial (landing)
├── public/                    _redirects, ícone e imagem do link compartilhado
├── scripts/testar-banco.sh    testes do banco num Postgres local
├── src/
│   ├── landing/               código e estilo da página inicial
│   ├── App.tsx                rotas: /demo, /entrar, /cadastro, /plataforma, /painel, /convite/<token>, /nova-senha, /<slug>
│   ├── lib/                   lógica (mensagens, Pix, cores, fontes, faturamento...) e testes
│   ├── componentes/           peças reutilizáveis (Capa, seletor de fonte, gráfico...)
│   ├── temas/                 cores e fontes dos 4 segmentos
│   └── paginas/               página pública, login, convite, plataforma do admin e painel do dono
│       └── painel/            abas do painel (Agenda, Pedidos, Produtos, Faturamento, Ajustes...)
└── supabase/
    ├── migrations/            0001 a 0011, aplicadas em ordem
    ├── seed.sql               moldes dos 4 segmentos
    ├── functions/cadastro/    cria a conta e o negócio de quem se cadastra pelo site
    ├── functions/convite/     cria a conta do dono pelo convite
    ├── functions/senha/       link de senha nova gerado pelo admin
    └── testes/                testes do banco (só local)
```

## Rotas do site

| Endereço | O que abre |
| --- | --- |
| `/` | Landing: apresentação, personalização ao vivo, preço e WhatsApp de vendas |
| `/demo` | Vitrine dos componentes nos 4 temas |
| `/<slug>` | Página do negócio: agendamento (barbearia, beleza) ou pedidos (loja, lanchonete) |
| `/entrar` | Login do admin e dos donos |
| `/plataforma` | Painel do admin: negócios, convites, "Entrar como dono", WhatsApp de suporte |
| `/painel` | Painel do dono: Agenda, Serviços, Equipe ou Pedidos e Produtos; Faturamento e Ajustes (Aparência, Mensagens, Entrega e pagamento, Meu negócio) |
| `/cadastro` | A pessoa cria a própria página, sem convite |
| `/convite/<código>` | O dono cria a conta pelo convite |

## No ar

- Site: Cloudflare Pages em **escolheaqui.pages.dev**, publica sozinho a cada push na `main`.
  Variáveis: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (chave *publishable*; quem protege os dados é a RLS).
- Banco: Supabase, projeto `escolheaqui` (São Paulo), URL `https://polmtlpqorexjvwicxxf.supabase.co`.
  Migrações 0001 a 0009 e seed aplicados (0010 e 0011 a aplicar); Edge Function `convite` publicada (`senha` a publicar); bucket de imagens `midia`.

## Como rodar

Precisa do Node.js 20 ou mais novo.

```bash
npm install
cp .env.example .env.local   # e preencha com os dados do Supabase
npm run dev                  # http://localhost:5173
npm test                     # testes da lógica
npm run db:testar            # testes do banco (precisa do PostgreSQL 15+ instalado)
npm run build                # o mesmo build que a Cloudflare roda
```

## Montar o banco num projeto Supabase novo

1. No **SQL Editor**, rode `supabase/migrations/0001` a `0011`, nesta ordem, e depois `supabase/seed.sql`.
   **Não** rode nada de `supabase/testes/` no Supabase: essa pasta só imita o Supabase para testes locais.
2. Publique a Edge Function `supabase/functions/convite`.
3. Crie a sua conta em **Authentication > Users**, copie o seu id e torne-se admin:
   ```sql
   insert into admins_plataforma (usuario_id) values ('SEU-UUID-AQUI');
   ```
4. Entre em `/entrar` e cadastre os clientes em `/plataforma` (veja docs/ACESSO.md).

## Regras importantes

- **Dinheiro sempre em centavos** (inteiro). R$ 89,90 = `8990`.
- **Pedidos e agendamentos só entram pelas funções** `criar_pedido` e `criar_agendamento`, que recalculam preços
  e conferem horários. A mensagem do WhatsApp usa o que a função devolveu, nunca os valores da tela.
- **O botão do WhatsApp é um link de verdade** (`<a target="_blank">`), não `window.open`.
- **Componentes usam só variáveis do tema.** A identidade de cada cliente (tabela `identidades`) sobrescreve essas variáveis.
- **O link do negócio só muda pelo admin** (o banco recusa a troca feita pelo dono).
- Horários gravados em UTC e mostrados no fuso do negócio (`negocios.fuso`).
