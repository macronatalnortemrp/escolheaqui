import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maisUmMes, situacaoDoPlano, type Status } from './plano.ts';

const em = (status: Status, vence_em: string | null) => situacaoDoPlano({ status, vence_em }, '2027-02-07');

test('teste grátis: avisa nos últimos 10 dias e pausa no dia seguinte ao fim', () => {
  assert.deepEqual(em('teste', '2027-02-18'), { tipo: 'teste', dias: 11, texto: 'Faltam 11 dias' });
  assert.equal(em('teste', '2027-02-17').tipo, 'acabando');
  assert.deepEqual(em('teste', '2027-02-07'), { tipo: 'acabando', dias: 0, texto: 'Acaba hoje' });
  assert.equal(em('teste', '2027-02-06').tipo, 'pausada');
  assert.equal(em('teste', null).tipo, 'teste');
});

test('plano pago nunca pausa sozinho', () => {
  assert.equal(em('ativo', '2027-01-01').tipo, 'vencido');
  assert.equal(em('ativo', '2027-03-01').tipo, 'ativo');
  assert.deepEqual(em('ativo', null), { tipo: 'cortesia', dias: null, texto: 'Cortesia' });
  assert.equal(em('suspenso', '2027-12-01').tipo, 'pausada');
});

test('mais um mês conta do vencimento, ou de hoje se já passou', () => {
  assert.equal(maisUmMes('2027-01-31', '2027-01-10'), '2027-02-28');
  assert.equal(maisUmMes('2026-12-20', '2027-01-10'), '2027-02-10');
  assert.equal(maisUmMes(null, '2026-12-31'), '2027-01-31');
});
