import { test } from 'node:test';
import assert from 'node:assert/strict';
import { andamentoDaComanda, contaDaComanda, espera, linkDaMesa, mesaDoEndereco, situacaoDaConta, tituloDaComanda, type PedidoDaComanda } from './mesa.ts';
import { matrizDoQr } from './qr.ts';

const pedido = (p: Partial<PedidoDaComanda>): PedidoDaComanda => ({
  id: 'x', numero: 1, cliente_nome: '', itens: [], total_centavos: 1000, status: 'novo', aceito: true, origem: 'equipe',
  pago_em: null, pagamento: null, observacao: null, criado_em: '2026-12-27T19:00:00Z', ...p,
});

test('conta: cancelado não entra, o que falta aceitar fica à parte e o pago não se cobra de novo', () => {
  const c = contaDaComanda([
    pedido({ total_centavos: 6200 }),
    pedido({ total_centavos: 2200, aceito: false, origem: 'qr' }),
    pedido({ total_centavos: 900, status: 'cancelado' }),
    pedido({ total_centavos: 500, pago_em: '2026-12-27T19:05:00Z' }),
  ]);
  assert.equal(c.total, 6700);
  assert.equal(c.aReceber, 6200);
  assert.equal(c.pago, 500);
  assert.equal(c.faltaAceitar.length, 1);
});

test('título e andamento da comanda', () => {
  assert.equal(tituloDaComanda({ numero: 5, nome: 'João' }), 'Mesa 5');
  assert.equal(tituloDaComanda({ numero: null, nome: 'Carla' }), 'Carla');
  assert.equal(andamentoDaComanda([pedido({}), pedido({ status: 'separando' })]), '1 pedido novo, 1 em preparo');
  assert.equal(andamentoDaComanda([pedido({ status: 'separando' }), pedido({ status: 'separando' })]), '2 pedidos em preparo');
  assert.equal(andamentoDaComanda([pedido({ status: 'concluido' })]), '');
});

test('espera em minutos, horas e dias', () => {
  const t = Date.parse('2026-12-27T20:00:00Z');
  assert.equal(espera('2026-12-27T19:59:40Z', t), 'agora');
  assert.equal(espera('2026-12-27T19:48:00Z', t), 'há 12 min');
  assert.equal(espera('2026-12-27T18:55:00Z', t), 'há 1 h 05');
  assert.equal(espera('2026-12-26T19:00:00Z', t), 'há 1 dia');
});

test('link do QR code vai e volta, e link estranho é ignorado', () => {
  const link = linkDaMesa('https://escolheaqui.pages.dev', 'chapa-quente', { mesa: 5, codigo: 'a1b2c3d4e5' });
  assert.deepEqual(mesaDoEndereco(new URL(link).hash), { mesa: 5, codigo: 'a1b2c3d4e5' });
  for (const h of ['', '#mesa=5', '#mesa=x.a1b2c3d4e5', '#mesa=5.a1b2c3d4e5<script>', '#cartao=abc']) assert.equal(mesaDoEndereco(h), null);
});

test('frase da conta do cliente acompanha o pedido mais atrasado', () => {
  const f = (l: [PedidoDaComanda['status'], boolean][]) => situacaoDaConta(l.map(([status, aceito]) => ({ status, aceito })), 'Chapa').titulo;
  assert.equal(f([['novo', false], ['separando', true]]), 'Pedido enviado');
  assert.equal(f([['separando', true], ['concluido', true]]), 'Pedido na cozinha');
  assert.equal(f([['novo', true]]), 'Pedido recebido');
  assert.equal(f([['cancelado', false], ['concluido', true]]), 'Pedido não aceito');
  assert.equal(f([['concluido', true]]), 'Tudo entregue');
});

test('QR code: matriz quadrada com os três cantos de leitura', async () => {
  const m = await matrizDoQr('https://escolheaqui.pages.dev/chapa-quente#mesa=5.a1b2c3d4e5');
  assert.ok(m.n >= 21 && (m.n - 21) % 4 === 0);
  assert.ok(m.d.startsWith('M0 0h7v1h-7z'));
});
