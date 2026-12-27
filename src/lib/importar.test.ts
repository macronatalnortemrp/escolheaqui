import test from 'node:test';
import assert from 'node:assert/strict';
import { lerArquivoDaLoja, linhasDaLoja, resumoDaLoja } from './importar.ts';

const IMG = 'data:image/webp;base64,AAAA';
const base = () => ({
  tipo: 'escolheaqui-loja', versao: 1, nome: 'Loja Teste', whatsapp: '(84) 98888-7777', segmento: 'comida',
  aparencia: { cores: { fundo: '#fff' }, fonte_titulo: 'pacifico', logo: IMG },
  categorias: [{ nome: 'Açaí', itens: [
    { nome: 'Copo', preco_centavos: 1500, fotos: [IMG], tamanhos: [{ tamanho: '300 ml' }, { tamanho: '500 ml', preco_extra_centavos: 500 }],
      grupos: [{ nome: 'Adicionais', max: 2, opcoes: [{ nome: 'Granola' }, { nome: 'Morango', preco_extra_centavos: 200 }] }] },
    { nome: 'Garrafa', preco_centavos: null },
  ] }],
}) as Record<string, any>;
const ler = (mudar?: (l: Record<string, any>) => void) => { const l = base(); mudar?.(l); return lerArquivoDaLoja(JSON.stringify(l)); };

test('arquivo de loja: lê, completa o link e normaliza', () => {
  const l = ler();
  assert.equal(l.slug, 'loja-teste');
  assert.equal(l.whatsapp, '5584988887777');
  assert.equal(l.aparencia.cores.cor_fundo, '#FFFFFF');
  assert.equal(l.aparencia.cores.cor_texto, null);
  assert.deepEqual(l.negocio, {});
  assert.deepEqual(resumoDaLoja(l), { categorias: 1, itens: 2, semPreco: ['Garrafa'], imagens: 2 });
});

test('arquivo de loja: item sem preço entra desligado e os ids se ligam', () => {
  let n = 0;
  const s = linhasDaLoja(ler(), 'neg', () => `id${++n}`);
  assert.deepEqual(s.itens.map((i) => [i.nome, i.ativo, i.preco_centavos]), [['Copo', true, 1500], ['Garrafa', false, 0]]);
  assert.equal(s.itens[0].categoria_id, s.categorias[0].id);
  assert.ok(s.variacoes.every((v) => v.item_id === s.itens[0].id) && s.variacoes.length === 2);
  assert.ok(s.opcoes.every((o) => o.grupo_id === s.grupos[0].id));
  assert.equal(s.fotos[0].item_id, s.itens[0].id);
});

test('arquivo de loja: agenda pede duração e aceita equipe', () => {
  const agenda = (l: Record<string, any>) => { l.segmento = 'barbearia'; l.categorias = [{ nome: 'Cabelo', itens: [{ nome: 'Corte', preco_centavos: 3000, duracao_min: 40 }] }]; };
  const l = ler((x) => { agenda(x); x.equipe = [{ nome: 'Rui', dias: [{ dia_semana: 1, inicio: '09:00', fim: '18:00' }] }]; });
  const s = linhasDaLoja(l, 'neg');
  assert.equal(s.itens[0].tipo, 'servico');
  assert.equal(s.expedientes[0].profissional_id, s.profissionais[0].id);
  assert.throws(() => ler((x) => { agenda(x); delete x.categorias[0].itens[0].duracao_min; }), /duração/);
  assert.throws(() => ler((x) => { agenda(x); x.equipe = [{ nome: 'Rui', dias: [{ dia_semana: 1, inicio: '18:00', fim: '09:00' }] }]; }), /depois do início/);
});

test('arquivo de loja: recusa o que está errado, com frase clara', () => {
  assert.throws(() => lerArquivoDaLoja('oi'), /não é de uma loja/);
  assert.throws(() => lerArquivoDaLoja('{}'), /não é de uma loja/);
  assert.throws(() => ler((l) => { l.versao = 2; }), /versão/);
  assert.throws(() => ler((l) => { l.whatsapp = '123'; }), /WhatsApp/);
  assert.throws(() => ler((l) => { l.aparencia.logo = 'https://x.com/a.png'; }), /Logo/);
  assert.throws(() => ler((l) => { l.aparencia.fonte_titulo = 'comic'; }), /fonte/);
  assert.throws(() => ler((l) => { l.categorias[0].itens[0].preco_centavos = 15.5; }), /Copo: preço/);
  assert.throws(() => ler((l) => { l.categorias = []; }), /sem produtos/);
});
