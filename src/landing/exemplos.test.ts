import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternar, convitePersonalizado, mensagemExemplo, NEGOCIOS, TEMAS, total, WHATSAPP_VENDAS } from './exemplos.ts';
import { PALETAS } from './personalizar.ts';
import { avisosDeContraste } from '../lib/cores.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';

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

test('convite leva o nome digitado para o WhatsApp de vendas', () => {
  assert.match(convitePersonalizado('  Açaí & Cia ', 'comida'), /para Açaí & Cia \(Lanchonete\)/);
  assert.doesNotMatch(convitePersonalizado('', 'moda'), /para  /);
  const link = linkWhatsApp(WHATSAPP_VENDAS, convitePersonalizado('Açaí & Cia', 'comida'));
  assert.ok(link.startsWith('https://wa.me/5584988981921?text='));
  assert.ok(link.includes('%26'));
});

test('todas as paletas oferecidas são legíveis', () => {
  for (const p of PALETAS) assert.deepEqual(avisosDeContraste(p.cores), [], p.nome);
  assert.equal(TEMAS.length, 4);
});
