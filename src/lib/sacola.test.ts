import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  acharVariacao, adicionar, coresETamanhos, detalhesDaLinha, faltaEscolher, gerarGrade, lerEntrega, limparSacola,
  ordenarTamanhos, precoUnitario, quantidadeTotal, subtotal, taxaDoBairro, type Produto,
} from './sacola.ts';

const smash: Produto = {
  id: 'smash', categoria_id: null, nome: 'Smash da Chapa', descricao: null, preco_centavos: 2800, preco_promo_centavos: null, fotos: [],
  variacoes: [],
  grupos: [
    { id: 'ponto', nome: 'Ponto', min: 1, max: 1, opcoes: [{ id: 'ao', nome: 'Ao ponto', preco_extra_centavos: 0 }, { id: 'bem', nome: 'Bem passado', preco_extra_centavos: 0 }] },
    { id: 'adic', nome: 'Adicionais', min: 0, max: 2, opcoes: [{ id: 'bacon', nome: 'Bacon', preco_extra_centavos: 400 }, { id: 'ovo', nome: 'Ovo', preco_extra_centavos: 200 }] },
  ],
};

const vestido: Produto = {
  id: 'vestido', categoria_id: null, nome: 'Vestido Linho', descricao: null, preco_centavos: 18900, preco_promo_centavos: 15900, fotos: [],
  variacoes: [
    { id: 'pm', cor: 'Preto', tamanho: 'M', estoque: 2, preco_extra_centavos: 0 },
    { id: 'pg', cor: 'Preto', tamanho: 'G', estoque: 0, preco_extra_centavos: 0 },
    { id: 'agg', cor: 'Areia', tamanho: 'GG', estoque: null, preco_extra_centavos: 1000 },
    { id: 'ap', cor: 'Areia', tamanho: 'P', estoque: 3, preco_extra_centavos: 0 },
  ],
  grupos: [],
};

test('preço da unidade: promoção, variação e adicionais', () => {
  assert.equal(precoUnitario(smash, null, ['ao', 'bacon', 'ovo']), 3400);
  assert.equal(precoUnitario(vestido, 'agg', []), 16900);
  assert.equal(precoUnitario(vestido, 'pm', []), 15900);
});

test('o que falta escolher', () => {
  assert.equal(faltaEscolher(smash, null, []), 'Escolha: Ponto.');
  assert.equal(faltaEscolher(smash, null, ['ao', 'bacon', 'ovo']), null);
  assert.equal(faltaEscolher(smash, null, ['ao', 'bacon', 'ovo', 'ovo2']), null);
  assert.equal(faltaEscolher(vestido, null, []), 'Escolha a cor e o tamanho.');
  assert.equal(faltaEscolher(vestido, 'pg', []), 'Essa opção acabou. Escolha outra.');
  assert.equal(faltaEscolher(vestido, 'pm', []), null);
});

test('sacola junta itens iguais e soma', () => {
  let s = adicionar([], { item_id: 'smash', variacao_id: null, opcoes: ['bacon', 'ao'], observacao: 'Sem cebola ', quantidade: 1 });
  s = adicionar(s, { item_id: 'smash', variacao_id: null, opcoes: ['ao', 'bacon'], observacao: 'sem cebola', quantidade: 2 });
  s = adicionar(s, { item_id: 'vestido', variacao_id: 'pm', opcoes: [], observacao: '', quantidade: 1 });
  assert.equal(s.length, 2);
  assert.equal(s[0].quantidade, 3);
  assert.equal(quantidadeTotal(s), 4);
  assert.equal(subtotal(s, [smash, vestido]), 3200 * 3 + 15900);
  assert.deepEqual(detalhesDaLinha(smash, s[0]), ['ao ponto', 'bacon']);
  assert.deepEqual(detalhesDaLinha(vestido, s[1]), ['Preto, M']);
});

test('sacola descarta o que saiu do catálogo', () => {
  const s = [
    { chave: 'a', item_id: 'smash', variacao_id: null, opcoes: ['ao'], observacao: '', quantidade: 1 },
    { chave: 'b', item_id: 'sumiu', variacao_id: null, opcoes: [], observacao: '', quantidade: 1 },
    { chave: 'c', item_id: 'vestido', variacao_id: 'pg', opcoes: [], observacao: '', quantidade: 1 },
    { chave: 'd', item_id: 'smash', variacao_id: null, opcoes: ['ao', 'velha'], observacao: '', quantidade: 1 },
  ];
  assert.deepEqual(limparSacola(s, [smash, vestido]).map((l) => l.chave), ['a']);
});

test('taxa de entrega por bairro, como no banco', () => {
  const e = lerEntrega({ entrega: true, taxa_padrao_centavos: 800, taxas: [{ bairro: 'Centro', taxa_centavos: 500 }, { bairro: ' ', taxa_centavos: 1 }] });
  assert.equal(e.retirada, true);
  assert.equal(e.taxas.length, 1);
  assert.equal(taxaDoBairro(e, ' centro '), 500);
  assert.equal(taxaDoBairro(e, 'Tirol'), 800);
  assert.deepEqual(lerEntrega(null), { retirada: true, entrega: false, taxa_padrao_centavos: 0, taxas: [], tempo: undefined });
});

test('cores, tamanhos e grade', () => {
  assert.deepEqual(ordenarTamanhos(['GG', '38', 'P', 'M', '36', 'XG']), ['P', 'M', 'GG', 'XG', '36', '38']);
  assert.deepEqual(coresETamanhos(vestido.variacoes), { cores: ['Preto', 'Areia'], tamanhos: ['P', 'M', 'G', 'GG'] });
  assert.equal(acharVariacao(vestido.variacoes, 'Areia', 'P')?.id, 'ap');
  assert.equal(acharVariacao(vestido.variacoes, 'Areia', 'M'), null);
  assert.deepEqual(gerarGrade('Preto, Azul', 'G, P'), [
    { cor: 'Preto', tamanho: 'P' }, { cor: 'Preto', tamanho: 'G' }, { cor: 'Azul', tamanho: 'P' }, { cor: 'Azul', tamanho: 'G' },
  ]);
  assert.deepEqual(gerarGrade('', 'M; M; P'), [{ cor: null, tamanho: 'P' }, { cor: null, tamanho: 'M' }]);
  assert.deepEqual(gerarGrade(' ', ''), []);
});

test('aviso ao cliente conforme o andamento do pedido', async () => {
  const { mensagemAndamentoPedido } = await import('./mensagens.ts');
  const d = { cliente: 'João Silva', numero: '0042', negocio: 'Chapa Quente', total: 'R$ 69,00', entrega: 'retirada' as const, endereco: 'Av. Central, 300', comida: true };
  assert.equal(mensagemAndamentoPedido('separando', d), 'Olá, João! Recebemos seu pedido nº 0042 em Chapa Quente (R$ 69,00) e já estamos preparando. Avisamos aqui quando estiver pronto.');
  assert.equal(mensagemAndamentoPedido('pronto', d), 'Olá, João! Seu pedido nº 0042 está pronto para retirada em Av. Central, 300. Te esperamos!');
  assert.match(mensagemAndamentoPedido('pronto', { ...d, entrega: 'entrega' }), /sai para entrega/);
});

import { profissionaisQueFazem, ligacoesParaSalvar, descreverBloqueio } from './equipe.ts';

test('quem faz cada serviço', () => {
  const profs = [{ id: 'ana' }, { id: 'bia' }, { id: 'cris' }];
  const lig = [{ profissional_id: 'bia', item_id: 'mao' }, { profissional_id: 'cris', item_id: 'mao' }, { profissional_id: 'cris', item_id: 'pe' }];
  assert.deepEqual(profissionaisQueFazem(profs, lig, ['mao']).map((p) => p.id), ['ana', 'bia', 'cris']);
  assert.deepEqual(profissionaisQueFazem(profs, lig, ['mao', 'pe']).map((p) => p.id), ['ana', 'cris']);
  assert.deepEqual(profissionaisQueFazem(profs, lig, ['sobrancelha']).map((p) => p.id), ['ana']);
  assert.deepEqual(ligacoesParaSalvar(['mao', 'pe'], ['mao', 'pe']), []);
  assert.deepEqual(ligacoesParaSalvar(['pe', 'velho'], ['mao', 'pe']), ['pe']);
});

test('folga descrita no fuso do negócio', () => {
  const f = 'America/Fortaleza';
  assert.equal(descreverBloqueio('["2026-12-25 03:00:00+00","2026-12-26 03:00:00+00")', f), 'Sex, 25/12');
  assert.equal(descreverBloqueio('["2026-12-24 03:00:00+00","2026-12-27 03:00:00+00")', f), '24/12 a 26/12');
  assert.equal(descreverBloqueio('["2026-12-08 17:00:00+00","2026-12-08 21:30:00+00")', f), 'Ter, 8/12, das 14h às 18h30');
});
