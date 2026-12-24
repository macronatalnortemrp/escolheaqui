import test from 'node:test';
import assert from 'node:assert/strict';
import { descontoDoPremio, frasePrograma, linkDoCartao, telNormal, textoDoCartao, textoFalta, tituloPremio, tokenDoEndereco, unidadeDo, type Programa } from './fidelidade.ts';

const programa: Programa = {
  ativo: true, meta: 10, servicos: [], minimo_centavos: 0, premio_tipo: 'gratis', premio_item_id: 'x', premio_nome: 'Corte',
  premio_centavos: 4000, premio_percentual: null, premio_max_centavos: null, validade_dias: 60,
};
const visita = unidadeDo({ modulos: ['agendamento'], tema: 'barbearia' });

test('telefone escrito de jeitos diferentes vira o mesmo número', () => {
  for (const t of ['(84) 99999-0000', '+55 84 99999-0000', '84 9999-0000', '084999990000']) assert.equal(telNormal(t), '84999990000');
  assert.equal(telNormal('(84) 3222-0000'), '8432220000');
  assert.equal(telNormal('55 99999-0000'), '55999990000'); // DDD 55 não é código do país
  assert.equal(telNormal('9999'), null);
});

test('textos mudam por segmento e no singular', () => {
  assert.equal(textoFalta(7, 10, visita), 'Faltam 3 visitas');
  assert.equal(textoFalta(9, 10, visita), 'Falta 1 visita');
  assert.equal(textoFalta(8, 10, unidadeDo({ modulos: ['pedidos'], tema: 'comida' })), 'Faltam 2 pedidos');
  assert.equal(unidadeDo({ modulos: ['pedidos'], tema: 'moda' }).varios, 'compras');
  assert.equal(frasePrograma(programa, visita), 'A cada 10 visitas, você ganha: Corte grátis');
});

test('desconto igual ao do banco', () => {
  const gratis = { tipo: 'gratis', nome: 'Corte', centavos: 4000, percentual: null, max_centavos: null } as const;
  assert.equal(descontoDoPremio(gratis, 7000), 4000);
  assert.equal(descontoDoPremio(gratis, 3000), 3000); // nunca passa do total
  const pct = { tipo: 'percentual', nome: null, centavos: null, percentual: 50, max_centavos: 2000 } as const;
  assert.equal(descontoDoPremio(pct, 9000), 2000);
  assert.equal(descontoDoPremio({ ...pct, max_centavos: null, percentual: 15 }, 3330), 500);
  assert.equal(tituloPremio({ ...gratis, tipo: 'valor' }), 'R$ 40,00 de desconto');
});

test('link do cartão vai e volta, e lixo é ignorado', () => {
  const link = linkDoCartao('https://escolheaqui.pages.dev', 'barba', 'abc123def456');
  assert.equal(tokenDoEndereco(new URL(link).hash), 'abc123def456');
  assert.equal(tokenDoEndereco('#type=recovery'), null);
  assert.match(textoDoCartao({ feitos: 7, premios: [], token: 'x' }, programa, visita, link), /^Faltam 3 visitas para você ganhar: Corte grátis\.\nSeu cartão fidelidade: https/);
});
