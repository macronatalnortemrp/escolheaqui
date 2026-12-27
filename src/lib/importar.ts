// Arquivo de loja pronta: o que o admin importa em /plataforma para criar um negócio já montado.
// Aqui fica só a leitura e a conferência do arquivo, e a montagem das linhas do banco (sem rede, com testes).
// Quem envia as imagens e grava é o criarLoja.ts.
import { normalizarHex } from './cores.ts';
import type { LayoutCapa } from './capa.ts';
import { acharFonteTexto, acharFonteTitulo } from './fontes.ts';
import { paraSlug } from './formatar.ts';
import { layoutParaSalvar } from './capa.ts';
import { problemaNoDia, whatsappParaSalvar } from './painel.ts';

export const TIPO_DO_ARQUIVO = 'escolheaqui-loja';
export const SEGMENTOS_DO_ARQUIVO = ['moda', 'comida', 'barbearia', 'manicure'] as const;
const DE_AGENDA = ['barbearia', 'manicure'];
const FORMAS = ['pix', 'cartao', 'dinheiro'] as const;
const PAPEIS = ['fundo', 'cartao', 'texto', 'destaque', 'detalhe'] as const;
/** O bucket "midia" recusa acima de 2 MB. */
const MAX_IMAGEM = 2 * 1024 * 1024;
const MAX_FOTOS = 8;

export interface OpcaoDaLoja { nome: string; preco_extra_centavos: number }
export interface GrupoDaLoja { nome: string; min: number; max: number; opcoes: OpcaoDaLoja[] }
export interface ItemDaLoja {
  nome: string;
  descricao: string | null;
  /** null = o preço ainda não foi confirmado: o item entra desligado. */
  preco_centavos: number | null;
  preco_promo_centavos: number | null;
  duracao_min: number | null;
  fotos: string[];
  tamanhos: { cor: string | null; tamanho: string | null; estoque: number | null; preco_extra_centavos: number }[];
  grupos: GrupoDaLoja[];
}
export interface DiaDaLoja { dia_semana: number; inicio: string; fim: string; intervalo_inicio: string | null; intervalo_fim: string | null }
export interface LojaPronta {
  nome: string;
  slug: string;
  whatsapp: string;
  segmento: (typeof SEGMENTOS_DO_ARQUIVO)[number];
  /** Só os campos que vieram no arquivo; o resto fica com o padrão do banco. */
  negocio: Record<string, unknown>;
  aparencia: {
    cores: Record<`cor_${(typeof PAPEIS)[number]}`, string | null>;
    fonte_titulo: string | null;
    fonte_texto: string | null;
    frase: string | null;
    subtitulo: string | null;
    escurecer: number;
    capa_layout: LayoutCapa | null;
    logo: string | null;
    capa: string | null;
    textura: string | null;
  };
  categorias: { nome: string; itens: ItemDaLoja[] }[];
  equipe: { nome: string; dias: DiaDaLoja[] }[];
}

type Obj = Record<string, unknown>;
const falhar = (frase: string): never => { throw new Error(frase); };
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function texto(v: unknown, max: number, onde: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') return falhar(`${onde}: era para ser um texto.`);
  const t = v.trim();
  if (t.length > max) falhar(`${onde}: passou de ${max} letras.`);
  return t || null;
}

function centavos(v: unknown, onde: string): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100_000_00) return falhar(`${onde}: preço inválido. Use centavos, em número inteiro.`);
  return v;
}

function inteiro(v: unknown, padrao: number, min: number, max: number, onde: string): number {
  if (v === undefined || v === null) return padrao;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) return falhar(`${onde}: use um número inteiro de ${min} a ${max}.`);
  return v;
}

function imagem(v: unknown, onde: string): string | null {
  if (v === undefined || v === null) return null;
  const m = typeof v === 'string' ? /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+=*)$/.exec(v) : null;
  if (!m) return falhar(`${onde}: a imagem precisa ser WebP, JPG ou PNG, dentro do próprio arquivo.`);
  if (m[2].length * 0.75 > MAX_IMAGEM) falhar(`${onde}: a imagem passou de 2 MB.`);
  return v as string;
}

function lerItem(bruto: unknown, agenda: boolean): ItemDaLoja {
  const i = obj(bruto);
  const nome = texto(i.nome, 80, 'Nome do item') ?? falhar('Tem item sem nome no arquivo.');
  const preco = centavos(i.preco_centavos, nome);
  const promo = centavos(i.preco_promo_centavos, nome);
  if (promo !== null && (preco === null || promo >= preco)) falhar(`${nome}: o preço promocional precisa ser menor que o preço normal.`);
  const duracao = agenda ? inteiro(i.duracao_min, 0, 5, 720, `${nome}, duração em minutos`) : null;
  if (agenda && !duracao) falhar(`${nome}: falta a duração do serviço em minutos.`);
  const fotos = lista(i.fotos).map((f, k) => imagem(f, `${nome}, foto ${k + 1}`)).filter((f): f is string => Boolean(f));
  const maxFotos = agenda ? 1 : MAX_FOTOS;
  if (fotos.length > maxFotos) falhar(`${nome}: são no máximo ${maxFotos} foto${maxFotos > 1 ? 's' : ''}.`);
  const tamanhos = agenda ? [] : lista(i.tamanhos).map((b) => {
    const t = obj(b);
    const cor = texto(t.cor, 30, `${nome}, cor`);
    const tamanho = texto(t.tamanho, 20, `${nome}, tamanho`);
    if (!cor && !tamanho) falhar(`${nome}: toda variação precisa de cor, tamanho ou os dois.`);
    return { cor, tamanho, estoque: t.estoque == null ? null : inteiro(t.estoque, 0, 0, 99999, `${nome}, estoque`), preco_extra_centavos: centavos(t.preco_extra_centavos, `${nome}, ${tamanho ?? cor}`) ?? 0 };
  });
  const grupos = agenda ? [] : lista(i.grupos).map((b) => {
    const g = obj(b);
    const titulo = texto(g.nome, 60, `${nome}, grupo de opções`) ?? falhar(`${nome}: tem grupo de opções sem nome.`);
    const opcoes = lista(g.opcoes).map((x) => {
      const o = obj(x);
      const n = texto(o.nome, 60, `${nome}, ${titulo}`) ?? falhar(`${nome}, ${titulo}: tem opção sem nome.`);
      return { nome: n, preco_extra_centavos: centavos(o.preco_extra_centavos, `${nome}, ${n}`) ?? 0 };
    });
    if (!opcoes.length) falhar(`${nome}, ${titulo}: o grupo está sem opções.`);
    const max = inteiro(g.max, 1, 1, opcoes.length, `${nome}, ${titulo}, máximo de escolhas`);
    return { nome: titulo, min: inteiro(g.min, 0, 0, max, `${nome}, ${titulo}, mínimo de escolhas`), max, opcoes };
  });
  return { nome, descricao: texto(i.descricao, 300, `${nome}, descrição`), preco_centavos: preco, preco_promo_centavos: promo, duracao_min: duracao, fotos, tamanhos, grupos };
}

function lerDia(bruto: unknown, quem: string): DiaDaLoja {
  const d = obj(bruto);
  const hora = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  const dia = { dia_semana: inteiro(d.dia_semana, -1, 0, 6, `${quem}, dia da semana (0 = domingo)`), inicio: hora(d.inicio), fim: hora(d.fim) };
  if (dia.dia_semana < 0) falhar(`${quem}: falta o dia da semana em um dos horários.`);
  const intervalo = Boolean(d.intervalo_inicio || d.intervalo_fim);
  const ini = hora(d.intervalo_inicio); const fim = hora(d.intervalo_fim);
  const problema = problemaNoDia({ trabalha: true, inicio: dia.inicio, fim: dia.fim, intervalo, intervaloInicio: ini, intervaloFim: fim });
  if (problema) falhar(`Horário de ${quem}: ${problema}.`);
  return { ...dia, intervalo_inicio: intervalo ? ini : null, intervalo_fim: intervalo ? fim : null };
}

/** Lê e confere o arquivo inteiro antes de gravar qualquer coisa. O erro já vem na frase que aparece na tela. */
export function lerArquivoDaLoja(conteudo: string): LojaPronta {
  let bruto: Obj;
  try { bruto = obj(JSON.parse(conteudo)); } catch { return falhar('Este arquivo não é de uma loja pronta. Escolha o arquivo que termina em .json.'); }
  if (bruto.tipo !== TIPO_DO_ARQUIVO) falhar('Este arquivo não é de uma loja pronta. Escolha o arquivo que termina em .json.');
  if (bruto.versao !== 1) falhar('Este arquivo é de uma versão que o site ainda não conhece. Peça um novo.');

  const nome = texto(bruto.nome, 60, 'Nome do negócio') ?? '';
  if (nome.length < 2) falhar('O arquivo está sem o nome do negócio.');
  const segmento = SEGMENTOS_DO_ARQUIVO.find((s) => s === bruto.segmento) ?? falhar('O arquivo está sem o segmento (moda, comida, barbearia ou manicure).');
  const agenda = DE_AGENDA.includes(segmento);
  const whatsapp = whatsappParaSalvar(String(bruto.whatsapp ?? '')) ?? falhar('O WhatsApp do arquivo está inválido. Precisa ter DDD e número.');

  const negocio: Obj = {};
  const endereco = texto(bruto.endereco, 200, 'Endereço');
  if (endereco) negocio.endereco = endereco;
  if (bruto.formas_pagamento !== undefined) {
    const formas = lista(bruto.formas_pagamento);
    if (!formas.length || formas.some((f) => !FORMAS.includes(f as never))) falhar('Formas de pagamento: use pix, cartao e dinheiro.');
    negocio.formas_pagamento = formas;
  }
  const pix = obj(bruto.pix);
  for (const k of ['chave', 'nome', 'cidade'] as const) {
    const v = texto(pix[k], 80, `Pix, ${k}`);
    if (v) negocio[`pix_${k}`] = v;
  }
  if (bruto.entrega !== undefined && !agenda) {
    const e = obj(bruto.entrega);
    if (e.retirada === false && e.entrega !== true) falhar('Entrega: ligue a retirada, a entrega ou as duas.');
    const tempo = texto(e.tempo, 40, 'Tempo de entrega');
    negocio.entrega = {
      retirada: e.retirada !== false, entrega: e.entrega === true,
      taxa_padrao_centavos: centavos(e.taxa_padrao_centavos, 'Taxa de entrega') ?? 0,
      taxas: lista(e.taxas).map((b) => {
        const t = obj(b);
        const bairro = texto(t.bairro, 60, 'Bairro') ?? falhar('Tem taxa de entrega sem bairro.');
        return { bairro, taxa_centavos: centavos(t.taxa_centavos, `Taxa de ${bairro}`) ?? 0 };
      }),
      ...(tempo ? { tempo } : {}),
    };
  }

  const a = obj(bruto.aparencia);
  const cores = obj(a.cores);
  const coresLidas = Object.fromEntries(PAPEIS.map((p) => {
    if (cores[p] == null) return [`cor_${p}`, null];
    return [`cor_${p}`, normalizarHex(String(cores[p])) ?? falhar(`A cor "${p}" está inválida. Use o formato #RRGGBB.`)];
  })) as LojaPronta['aparencia']['cores'];
  const fonteTitulo = texto(a.fonte_titulo, 40, 'Fonte do título');
  const fonteTexto = texto(a.fonte_texto, 40, 'Fonte do texto');
  if (fonteTitulo && !acharFonteTitulo(fonteTitulo)) falhar(`A fonte de título "${fonteTitulo}" não existe na lista.`);
  if (fonteTexto && !acharFonteTexto(fonteTexto)) falhar(`A fonte de texto "${fonteTexto}" não existe na lista.`);

  const categorias = lista(bruto.categorias).map((b) => {
    const c = obj(b);
    const n = texto(c.nome, 60, 'Nome da categoria') ?? falhar('Tem categoria sem nome no arquivo.');
    return { nome: n, itens: lista(c.itens).map((i) => lerItem(i, agenda)) };
  });
  if (!categorias.some((c) => c.itens.length)) falhar(`O arquivo está sem ${agenda ? 'serviços' : 'produtos'}.`);

  const equipe = agenda ? lista(bruto.equipe).map((b) => {
    const p = obj(b);
    const n = texto(p.nome, 60, 'Nome na equipe') ?? falhar('Tem pessoa da equipe sem nome.');
    return { nome: n, dias: lista(p.dias).map((d) => lerDia(d, n)) };
  }) : [];

  return {
    nome, slug: paraSlug(texto(bruto.link, 40, 'Link') ?? nome), whatsapp, segmento, negocio,
    aparencia: {
      cores: coresLidas, fonte_titulo: fonteTitulo, fonte_texto: fonteTexto,
      frase: texto(a.frase, 60, 'Frase da capa'), subtitulo: texto(a.subtitulo, 120, 'Texto da capa'),
      escurecer: inteiro(a.escurecer, 45, 0, 80, 'Escurecer a capa'), capa_layout: layoutParaSalvar(obj(a.capa_layout) as LayoutCapa),
      logo: imagem(a.logo, 'Logo'), capa: imagem(a.capa, 'Foto da capa'), textura: imagem(a.textura, 'Textura'),
    },
    categorias, equipe,
  };
}

/** Números para conferir na tela antes de criar. */
export function resumoDaLoja(l: LojaPronta) {
  const itens = l.categorias.flatMap((c) => c.itens);
  return {
    categorias: l.categorias.length,
    itens: itens.length,
    semPreco: itens.filter((i) => i.preco_centavos === null).map((i) => i.nome),
    imagens: itens.reduce((n, i) => n + i.fotos.length, 0) + [l.aparencia.logo, l.aparencia.capa, l.aparencia.textura].filter(Boolean).length,
  };
}

/** Linhas de cada tabela, já com os ids ligados entre si. As fotos levam a imagem: a URL só existe depois do envio. */
export function linhasDaLoja(l: LojaPronta, negocio_id: string, novoId: () => string = () => crypto.randomUUID()) {
  const tipo = DE_AGENDA.includes(l.segmento) ? 'servico' : 'produto';
  const s = { categorias: [] as Obj[], itens: [] as Obj[], variacoes: [] as Obj[], grupos: [] as Obj[], opcoes: [] as Obj[],
    fotos: [] as { item_id: string; ordem: number; imagem: string }[], profissionais: [] as Obj[], expedientes: [] as Obj[] };
  let ordem = 0;
  l.categorias.forEach((c, k) => {
    const categoria_id = novoId();
    s.categorias.push({ id: categoria_id, negocio_id, nome: c.nome, ordem: k });
    for (const i of c.itens) {
      const item_id = novoId();
      s.itens.push({ id: item_id, negocio_id, categoria_id, tipo, nome: i.nome, descricao: i.descricao, preco_centavos: i.preco_centavos ?? 0,
        preco_promo_centavos: i.preco_promo_centavos, duracao_min: i.duracao_min, ativo: i.preco_centavos !== null, ordem: ordem++ });
      for (const v of i.tamanhos) s.variacoes.push({ id: novoId(), negocio_id, item_id, ...v, ativo: true });
      i.grupos.forEach((g, n) => {
        const grupo_id = novoId();
        s.grupos.push({ id: grupo_id, negocio_id, item_id, nome: g.nome, obrigatorio: g.min > 0, min: g.min, max: g.max, ordem: n });
        g.opcoes.forEach((o, m) => s.opcoes.push({ id: novoId(), negocio_id, grupo_id, ...o, ordem: m }));
      });
      i.fotos.forEach((f, n) => s.fotos.push({ item_id, ordem: n, imagem: f }));
    }
  });
  l.equipe.forEach((p, n) => {
    const profissional_id = novoId();
    s.profissionais.push({ id: profissional_id, negocio_id, nome: p.nome, ordem: n });
    for (const d of p.dias) s.expedientes.push({ negocio_id, profissional_id, ...d });
  });
  return s;
}
