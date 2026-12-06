-- 0001_estrutura.sql
-- Tabelas da plataforma. Todo dado de negócio carrega negocio_id (multi-tenant).
-- Valores em dinheiro são guardados em centavos (inteiro) para evitar erro de arredondamento.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Segmentos: o "molde" de cada ramo (moda, comida, barbearia, manicure)
-- ---------------------------------------------------------------------------
create table segmentos (
  id            text primary key,                 -- 'moda', 'comida', 'barbearia', 'manicure'
  nome          text not null,
  tema          text not null,                    -- nome do tema CSS: 'moda', 'comida', 'barbearia', 'beleza'
  modulos       text[] not null,                  -- {'pedidos'} ou {'agendamento'}
  recursos      jsonb not null default '{}',      -- recursos ligados por padrão
  itens_modelo  jsonb not null default '[]'       -- categorias e itens criados junto com o negócio
);

-- ---------------------------------------------------------------------------
-- Negócios (cada cliente que assina a plataforma)
-- ---------------------------------------------------------------------------
create table negocios (
  id                uuid primary key default gen_random_uuid(),
  -- O endereço do cliente: escolheaqui.com.br/<slug>. Alguns nomes ficam reservados para as telas do sistema.
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40)
                    check (slug <> all (array['painel', 'plataforma', 'admin', 'login', 'entrar', 'sair', 'cadastro',
                                              'conta', 'api', 'app', 'www', 'ajuda', 'suporte', 'planos', 'precos',
                                              'termos', 'privacidade', 'blog', 'convite', 'escolheaqui'])),
  nome              text not null check (length(nome) between 2 and 60),
  segmento_id       text not null references segmentos(id),
  tema              text not null,
  modulos           text[] not null,
  recursos          jsonb not null default '{}',
  aparencia         jsonb not null default '{}',   -- cor, frase de capa, fonte, seções visíveis, logo, capa
  whatsapp          text not null check (whatsapp ~ '^55[0-9]{10,11}$'),
  endereco          text,
  fuso              text not null default 'America/Fortaleza',
  pix_chave         text,
  pix_nome          text,
  pix_cidade        text,
  formas_pagamento  text[] not null default '{pix,cartao,dinheiro}',
  entrega           jsonb not null default '{"retirada": true, "entrega": false, "taxa_padrao_centavos": 0, "taxas": []}',
  regras_agenda     jsonb not null default '{"grade_min": 15, "antecedencia_min": 60, "dias_a_frente": 30}',
  status            text not null default 'teste' check (status in ('teste', 'ativo', 'suspenso')),
  vence_em          date,
  criado_em         timestamptz not null default now()
);

-- Quem administra a plataforma (você)
create table admins_plataforma (
  usuario_id uuid primary key
);

-- Quem pode entrar no painel de cada negócio
create table membros (
  negocio_id  uuid not null references negocios(id) on delete cascade,
  usuario_id  uuid not null,
  papel       text not null default 'dono' check (papel in ('dono', 'funcionario')),
  primary key (negocio_id, usuario_id)
);
create index membros_usuario on membros(usuario_id);

-- Convite de primeiro acesso do dono
create table convites (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios(id) on delete cascade,
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  expira_em   timestamptz not null default now() + interval '7 days',
  usado_em    timestamptz
);

-- Numeração sequencial por negócio (#0042)
create table contadores (
  negocio_id          uuid primary key references negocios(id) on delete cascade,
  ultimo_pedido       int not null default 0,
  ultimo_agendamento  int not null default 0
);

-- ---------------------------------------------------------------------------
-- Catálogo (produtos e serviços)
-- ---------------------------------------------------------------------------
create table categorias (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios(id) on delete cascade,
  nome        text not null,
  ordem       int not null default 0
);
create index categorias_negocio on categorias(negocio_id);

create table itens (
  id                    uuid primary key default gen_random_uuid(),
  negocio_id            uuid not null references negocios(id) on delete cascade,
  categoria_id          uuid references categorias(id) on delete set null,
  tipo                  text not null check (tipo in ('produto', 'servico')),
  nome                  text not null,
  descricao             text,
  preco_centavos        int not null check (preco_centavos >= 0),
  preco_promo_centavos  int check (preco_promo_centavos >= 0),
  duracao_min           int check (duracao_min > 0),
  ativo                 boolean not null default true,
  ordem                 int not null default 0,
  check (tipo = 'produto' or duracao_min is not null)
);
create index itens_negocio on itens(negocio_id);

create table variacoes (
  id                    uuid primary key default gen_random_uuid(),
  negocio_id            uuid not null references negocios(id) on delete cascade,
  item_id               uuid not null references itens(id) on delete cascade,
  cor                   text,
  tamanho               text,
  estoque               int check (estoque >= 0),        -- null = sem controle de estoque
  preco_extra_centavos  int not null default 0,
  ativo                 boolean not null default true
);
create index variacoes_item on variacoes(item_id);

create table fotos (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references negocios(id) on delete cascade,
  item_id      uuid not null references itens(id) on delete cascade,
  variacao_id  uuid references variacoes(id) on delete set null,
  url          text not null,
  ordem        int not null default 0
);
create index fotos_item on fotos(item_id);

-- Opções do item: "Ponto da carne" (obrigatório, escolhe 1), "Adicionais" (até 5)
create table grupos_opcoes (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references negocios(id) on delete cascade,
  item_id      uuid not null references itens(id) on delete cascade,
  nome         text not null,
  obrigatorio  boolean not null default false,
  min          int not null default 0 check (min >= 0),
  max          int not null default 1 check (max >= 1),
  ordem        int not null default 0,
  check (min <= max)
);
create index grupos_item on grupos_opcoes(item_id);

create table opcoes (
  id                    uuid primary key default gen_random_uuid(),
  negocio_id            uuid not null references negocios(id) on delete cascade,
  grupo_id              uuid not null references grupos_opcoes(id) on delete cascade,
  nome                  text not null,
  preco_extra_centavos  int not null default 0 check (preco_extra_centavos >= 0),
  ativo                 boolean not null default true,
  ordem                 int not null default 0
);
create index opcoes_grupo on opcoes(grupo_id);

-- ---------------------------------------------------------------------------
-- Agenda
-- ---------------------------------------------------------------------------
create table profissionais (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios(id) on delete cascade,
  nome        text not null,
  foto_url    text,
  ativo       boolean not null default true,
  ordem       int not null default 0
);
create index profissionais_negocio on profissionais(negocio_id);

-- Se um profissional não tiver nenhuma linha aqui, ele faz todos os serviços
create table profissional_servicos (
  profissional_id  uuid not null references profissionais(id) on delete cascade,
  item_id          uuid not null references itens(id) on delete cascade,
  negocio_id       uuid not null references negocios(id) on delete cascade,
  primary key (profissional_id, item_id)
);

create table expedientes (
  id                uuid primary key default gen_random_uuid(),
  negocio_id        uuid not null references negocios(id) on delete cascade,
  profissional_id   uuid not null references profissionais(id) on delete cascade,
  dia_semana        smallint not null check (dia_semana between 0 and 6),   -- 0 = domingo
  inicio            time not null,
  fim               time not null,
  intervalo_inicio  time,
  intervalo_fim     time,
  check (inicio < fim),
  check ((intervalo_inicio is null) = (intervalo_fim is null)),
  check (intervalo_inicio is null or (intervalo_inicio < intervalo_fim and intervalo_inicio >= inicio and intervalo_fim <= fim))
);
create index expedientes_prof on expedientes(profissional_id, dia_semana);

-- Folgas, feriados, consultas. profissional_id nulo = bloqueia todos
create table bloqueios (
  id               uuid primary key default gen_random_uuid(),
  negocio_id       uuid not null references negocios(id) on delete cascade,
  profissional_id  uuid references profissionais(id) on delete cascade,
  periodo          tstzrange not null,
  motivo           text
);
create index bloqueios_negocio on bloqueios using gist (negocio_id, periodo);

-- ---------------------------------------------------------------------------
-- Pedidos e agendamentos (gravados só pelas funções do arquivo 0003)
-- ---------------------------------------------------------------------------
create table pedidos (
  id                   uuid primary key default gen_random_uuid(),
  negocio_id           uuid not null references negocios(id) on delete cascade,
  numero               int not null,
  cliente_nome         text not null,
  cliente_tel          text not null,
  itens                jsonb not null,          -- cópia com nome e preço do momento
  subtotal_centavos    int not null,
  taxa_centavos        int not null default 0,
  total_centavos       int not null,
  pagamento            text not null check (pagamento in ('pix', 'cartao', 'dinheiro')),
  troco_para_centavos  int,
  entrega              text not null check (entrega in ('retirada', 'entrega')),
  bairro               text,
  endereco             text,
  observacao           text,
  status               text not null default 'novo'
                       check (status in ('novo', 'separando', 'pronto', 'saiu', 'concluido', 'cancelado')),
  criado_em            timestamptz not null default now(),
  unique (negocio_id, numero)
);
create index pedidos_negocio_data on pedidos(negocio_id, criado_em desc);

create table agendamentos (
  id                           uuid primary key default gen_random_uuid(),
  negocio_id                   uuid not null references negocios(id) on delete cascade,
  numero                       int not null,
  profissional_id              uuid not null references profissionais(id),
  servicos                     jsonb not null,  -- cópia com nome, preço e duração do momento
  periodo                      tstzrange not null,
  valor_centavos               int not null,
  taxa_deslocamento_centavos   int not null default 0,
  local                        text not null default 'estabelecimento' check (local in ('estabelecimento', 'domicilio')),
  endereco                     text,
  cor_esmalte                  text,
  observacao                   text,
  cliente_nome                 text not null,
  cliente_tel                  text not null,
  status                       text not null default 'pendente'
                               check (status in ('pendente', 'confirmado', 'concluido', 'cancelado')),
  criado_em                    timestamptz not null default now(),
  unique (negocio_id, numero),
  -- A trava principal: o mesmo profissional não pode ter dois horários sobrepostos
  constraint agendamento_sem_conflito exclude using gist (
    profissional_id with =,
    periodo with &&
  ) where (status in ('pendente', 'confirmado'))
);
create index agendamentos_negocio_periodo on agendamentos using gist (negocio_id, periodo);
