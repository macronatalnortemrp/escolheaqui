import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternar, mensagemExemplo, NEGOCIOS, TEMAS, total } from './exemplos.ts';
import { conferirMontagem, identidadeDaMontagem } from './montagem.ts';
import { PALETAS } from './personalizar.ts';
import { avisosDeContraste } from '../lib/cores.ts';

test('a escolha nunca fica vazia e mantém a ordem do cardápio', () => {
  assert.deepEqual(alternar([0, 2], 1), [0, 1, 2]);
  assert.deepEqual(alternar([0, 1], 0), [1]);
  assert.deepEqual(alternar([1], 1), [1]);
});

test('mensagem de exemplo soma o que foi escolhido', () => {
  const n = NEGOCIOS.comida;
  assert.equal(total(n, [0, 1]), 4300);
  const m = mensagemExemplo(n, [0, 1]);
  assert.equal(m.titulo, 'NOVO PEDIDO #0043');
  assert.equal(m.itens, '1x Smash da casa\n1x Batata frita');
  assert.equal(m.total, 'Total: R$ 43,00');
  assert.equal(mensagemExemplo(NEGOCIOS.barbearia, [0]).titulo, 'NOVO AGENDAMENTO #0043');
});

test('o que foi montado na landing chega ao cadastro no formato do banco', () => {
  const m = conferirMontagem({ tema: 'barbearia', escolhas: { nome: 'Barbearia do Zé', frase: ' Corte na hora ', paleta: 1, letra: 5, posicao: 'meio' } });
  assert.ok(m);
  const id = identidadeDaMontagem(m.escolhas);
  assert.equal(id.cor_destaque, '#2E6B3E');
  assert.equal(id.fonte_titulo, 'rye');
  assert.equal(id.frase, 'Corte na hora');
  assert.deepEqual(id.capa_layout, { info: { x: 50, y: 50 } });
  for (const p of PALETAS) for (const c of Object.values(p.cores)) assert.match(c, /^#[0-9A-F]{6}$/);
});

test('montagem guardada estranha ou antiga não quebra o cadastro', () => {
  assert.equal(conferirMontagem(null), null);
  assert.equal(conferirMontagem({ tema: 'toString' }), null);
  const m = conferirMontagem({ tema: 'moda', escolhas: { nome: 3, paleta: 99, letra: 'x', posicao: 'lado' } });
  assert.deepEqual(m?.escolhas, { nome: null, frase: null, paleta: null, letra: null, posicao: 'base' });
});

test('todas as paletas oferecidas são legíveis', () => {
  for (const p of PALETAS) assert.deepEqual(avisosDeContraste(p.cores), [], p.nome);
  assert.equal(TEMAS.length, 4);
});
