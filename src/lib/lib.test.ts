import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brl, telefoneBonito, whatsappInternacional, dataCurta, hora, numeroPedido } from './formatar.ts';
import { crc16, pixCopiaECola } from './pix.ts';
import { linkWhatsApp, mensagemAgendamento, mensagemPedido, type AgendamentoCriado, type PedidoCriado } from './whatsapp.ts';

test('dinheiro em reais', () => {
  assert.equal(brl(8990), 'R$ 89,90');
  assert.equal(brl(0), 'R$ 0,00');
  assert.equal(brl(123456), 'R$ 1.234,56');
});

test('telefones', () => {
  assert.equal(whatsappInternacional('(84) 99999-0000'), '5584999990000');
  assert.equal(whatsappInternacional('5584999990000'), '5584999990000');
  assert.equal(telefoneBonito('84999990000'), '(84) 99999-0000');
  assert.equal(telefoneBonito('5584999990000'), '(84) 99999-0000');
  assert.equal(numeroPedido(42), '0042');
});

test('datas no fuso do negócio', () => {
  const d = new Date('2026-11-28T17:30:00Z'); // 14:30 em Fortaleza
  assert.equal(hora(d, 'America/Fortaleza'), '14:30');
  assert.equal(dataCurta(d, 'America/Fortaleza'), 'sábado, 28/11');
});

test('CRC do Pix confere com o exemplo do manual do Banco Central', () => {
  const semCrc = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  assert.equal(crc16(semCrc), '1D3D');
});

test('Pix copia e cola com valor', () => {
  const codigo = pixCopiaECola({ chave: 'bellamoda@email.com', nome: 'Bella Moda Ltda', cidade: 'Natal', valorCentavos: 18780, identificador: 'PED0042' });
  assert.match(codigo, /^000201/);
  assert.ok(codigo.includes('0014br.gov.bcb.pix0119bellamoda@email.com'));
  assert.ok(codigo.includes('5406187.80'));
  assert.ok(codigo.includes('0507PED0042'));
  assert.equal(codigo.slice(-4), crc16(codigo.slice(0, -4)));
});

test('mensagem de pedido usa o que o banco devolveu', () => {
  const p: PedidoCriado = {
    numero: 43, negocio: 'Chapa Quente', whatsapp: '5584999990000', endereco_negocio: 'Av. Central, 300', pix_chave: null,
    itens: [{ nome: 'Smash da Chapa', quantidade: 2, variacao: null, opcoes: ['Ao ponto', 'Bacon'], observacao: 'sem cebola', total_centavos: 6400 }],
    subtotal_centavos: 6400, taxa_centavos: 500, total_centavos: 6900, entrega: 'entrega', pagamento: 'dinheiro',
  };
  const m = mensagemPedido(p, { nome: 'João', telefone: '(84) 98888-7777', endereco: 'Rua dos Coqueiros, 45', bairro: 'Centro', trocoParaCentavos: 10000 });
  assert.equal(m, [
    '*NOVO PEDIDO #0043* – Chapa Quente', '',
    '*Cliente:* João', '*WhatsApp:* (84) 98888-7777', '',
    '*Itens:*', '2x Smash da Chapa – R$ 64,00', '   ao ponto, bacon', '   Obs.: sem cebola', '',
    'Subtotal: R$ 64,00', 'Entrega (Centro): R$ 5,00', '*Total: R$ 69,00*', '',
    '*Pagamento:* Dinheiro', 'Troco para: R$ 100,00', '',
    '*Entregar em:* Rua dos Coqueiros, 45, Centro',
  ].join('\n'));
  assert.ok(linkWhatsApp(p.whatsapp, m).startsWith('https://wa.me/5584999990000?text=*NOVO%20PEDIDO'));
});

test('mensagem de agendamento em casa', () => {
  const a: AgendamentoCriado = {
    numero: 208, negocio: 'Studio Íris', whatsapp: '5584966663333', fuso: 'America/Fortaleza', endereco_negocio: null,
    profissional: 'Ana', servicos: [{ nome: 'Mão e pé', preco_centavos: 5000, duracao_min: 90 }],
    inicio: '2026-11-27T18:00:00Z', fim: '2026-11-27T19:30:00Z', valor_centavos: 6500, taxa_deslocamento_centavos: 1500, local: 'domicilio',
  };
  const m = mensagemAgendamento(a, { nome: 'Juliana', telefone: '84977772222', endereco: 'Rua das Acácias, 210', corEsmalte: 'Nude' });
  assert.ok(m.includes('*Data:* sexta, 27/11'));
  assert.ok(m.includes('*Horário:* 15:00 às 16:30'));
  assert.ok(m.includes('*Local:* Em casa: Rua das Acácias, 210'));
  assert.ok(m.includes('*Cor do esmalte:* Nude'));
  assert.ok(m.includes('*Valor:* R$ 65,00 (inclui R$ 15,00 de deslocamento), pagamento no local'));
});

import { proximosDias, hojeNoFuso } from './datas.ts';

test('dias do calendário no fuso do negócio', () => {
  // 02:00 UTC de 9/12 ainda é 8/12 (23h) em Fortaleza
  const agora = new Date('2026-12-09T02:00:00Z');
  assert.equal(hojeNoFuso('America/Fortaleza', agora), '2026-12-08');
  const dias = proximosDias('America/Fortaleza', 3, agora);
  assert.deepEqual(dias.map((d) => [d.iso, d.rotulo, d.semana]), [
    ['2026-12-08', 'Hoje', 2], ['2026-12-09', 'Amanhã', 3], ['2026-12-10', 'Qui', 4],
  ]);
});

import { lerPeriodo } from './datas.ts';
import { paraSlug } from './formatar.ts';

test('lê o período que vem do banco', () => {
  const [ini, fim] = lerPeriodo('["2026-12-08 12:00:00+00","2026-12-08 12:40:00+00")');
  assert.equal(ini.toISOString(), '2026-12-08T12:00:00.000Z');
  assert.equal(fim.toISOString(), '2026-12-08T12:40:00.000Z');
});

test('gera o link do negócio a partir do nome', () => {
  assert.equal(paraSlug('Studio Íris & Cia'), 'studio-iris-cia');
  assert.equal(paraSlug('  Barbearia do Zé!! '), 'barbearia-do-ze');
});

import { paraCentavos, centavosParaCampo, whatsappParaSalvar, problemaNoDia, erroAmigavel } from './painel.ts';

test('preço digitado vira centavos', () => {
  assert.equal(paraCentavos('89'), 8900);
  assert.equal(paraCentavos('89,9'), 8990);
  assert.equal(paraCentavos('R$ 89,90'), 8990);
  assert.equal(paraCentavos('1.234,50'), 123450);
  assert.equal(paraCentavos('1.234'), 123400);
  assert.equal(paraCentavos('89.90'), 8990);
  assert.equal(paraCentavos(''), null);
  assert.equal(paraCentavos('abc'), null);
  assert.equal(paraCentavos('1,234'), null);
  assert.equal(centavosParaCampo(8990), '89,90');
});

test('whatsapp para salvar', () => {
  assert.equal(whatsappParaSalvar('(84) 99999-0000'), '5584999990000');
  assert.equal(whatsappParaSalvar('+55 84 3222-1111'), '558432221111');
  assert.equal(whatsappParaSalvar('99999'), null);
});

test('dia de expediente', () => {
  const base = { trabalha: true, inicio: '09:00', fim: '18:00', intervalo: true, intervaloInicio: '12:00', intervaloFim: '13:00' };
  assert.equal(problemaNoDia(base), null);
  assert.equal(problemaNoDia({ ...base, fim: '08:00' }), 'o fim precisa ser depois do início');
  assert.equal(problemaNoDia({ ...base, intervaloFim: '19:00' }), 'o intervalo precisa ficar dentro do expediente');
  assert.equal(problemaNoDia({ ...base, trabalha: false, fim: '' }), null);
  assert.match(erroAmigavel('CAMPO_SO_ADMIN'), /administrador/);
});

import { preencherMensagem, textoDaMensagem, MODELOS } from './mensagens.ts';
import { FONTES_TITULO, FONTES_TEXTO, urlFontes, acharFonteTitulo, fontesParaSegmento, segmentoDoTema } from './fontes.ts';
import { contraste, textoSobre, normalizarHex, misturar, paletaDaImagem, avisosDeContraste, variaveisDaPaleta } from './cores.ts';
import { estiloDaIdentidade, identidadeVazia, paletaEmUso } from './identidade.ts';

test('mensagem personalizada', () => {
  const dados = { cliente: 'Fernanda', dia: 'sábado, 12/12', hora: '14:30', servicos: 'Mão e pé', profissional: 'Íris', valor: 'R$ 50,00', endereco: 'Rua das Palmeiras, 45', negocio: 'Studio Íris' };
  assert.equal(preencherMensagem('Oi, {cliente}! {dia} às {hora} com {profissional}.', dados), 'Oi, Fernanda! sábado, 12/12 às 14:30 com Íris.');
  const sem = preencherMensagem(MODELOS.confirmacao, { ...dados, endereco: '' });
  assert.ok(!sem.includes('{'));
  assert.ok(!sem.includes('\n\n\n'));
  assert.ok(!/\n\n.*\n\nSe/.test(sem));
  assert.equal(preencherMensagem('Linha\n{endereco}\nFim', { endereco: '' }), 'Linha\nFim');
  assert.equal(preencherMensagem('Valeu {cliente} {outra}', { cliente: 'Ana' }), 'Valeu Ana {outra}');
  assert.equal(preencherMensagem('Com {profissional}, ok', { profissional: '' }), 'Com, ok');
  assert.equal(textoDaMensagem('confirmacao', { confirmacao: '   ' }), MODELOS.confirmacao);
  assert.equal(textoDaMensagem('agradecimento', { agradecimento: 'Valeu!' }), 'Valeu!');
});

test('fontes', () => {
  assert.equal(FONTES_TITULO.length, 41);
  assert.equal(FONTES_TEXTO.length, 9);
  const ids = [...FONTES_TITULO, ...FONTES_TEXTO].map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^[a-z0-9-]{2,40}$/.test(id)), 'id aceito pelo banco');
  for (const seg of ['beleza', 'barbearia', 'lanchonete', 'vitrine'] as const) {
    const { sugeridas, outras } = fontesParaSegmento(seg);
    assert.ok(sugeridas.length >= 15, `${seg} tem opções`);
    assert.equal(sugeridas.length + outras.length, 41);
  }
  assert.equal(segmentoDoTema('comida'), 'lanchonete');
  assert.match(urlFontes([acharFonteTitulo('rye')!, acharFonteTitulo('pinyon-script')!, acharFonteTitulo('rye')!]), /family=Rye&family=Pinyon\+Script&display=swap$/);
});

test('cores', () => {
  assert.equal(normalizarHex('a1b2c3'), '#A1B2C3');
  assert.equal(normalizarHex('#abc'), '#AABBCC');
  assert.equal(normalizarHex('marrom'), null);
  assert.ok(Math.abs(contraste('#000000', '#FFFFFF') - 21) < 0.01);
  assert.equal(textoSobre('#7A4E2D'), '#FFFFFF');
  assert.equal(textoSobre('#F4E1D3'), '#1A1A1A');
  assert.equal(misturar('#000000', '#FFFFFF', 0.5), '#808080');
  const samara = { fundo: '#F4E1D3', cartao: '#FFF8F3', texto: '#3B2314', destaque: '#7A4E2D', detalhe: '#B08A4E' };
  assert.deepEqual(avisosDeContraste(samara), []);
  assert.equal(avisosDeContraste({ ...samara, texto: '#E8D0C0' }).length, 2);
  const v = variaveisDaPaleta(samara);
  assert.equal(v['--acento-texto'], '#FFFFFF');
  assert.equal(v['--titulo-secao'], samara.texto, 'dourado claro demais para título: usa o texto');
});

test('paleta tirada da logo', () => {
  // Logo de mentira: fundo bege, letras marrom-escuro, detalhe dourado
  const px: number[] = [];
  const pinta = (hex: string, n: number) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); for (let i = 0; i < n; i++) px.push(r, g, b, 255); };
  pinta('#F3DCCB', 600); pinta('#3A1A0C', 200); pinta('#A8844F', 150); pinta('#000000', 0);
  const p = paletaDaImagem(px);
  assert.ok(contraste(p.texto, p.fundo) >= 4.5, 'texto legível');
  assert.ok(contraste(p.destaque, p.cartao) >= 4.5, 'botão firme');
  assert.ok(/^#[0-9A-F]{6}$/.test(p.detalhe));
  assert.deepEqual(avisosDeContraste(p), []);
});

test('identidade completa o que falta com o tema', () => {
  const id = { ...identidadeVazia('n1'), cor_destaque: '#7A4E2D', fonte_titulo: 'pinyon-script', textura_url: 'https://x/t.webp' };
  assert.equal(paletaEmUso(id, 'beleza').fundo, '#F7F1EF');
  const e = estiloDaIdentidade(id, 'beleza') as Record<string, string>;
  assert.equal(e['--acento'], '#7A4E2D');
  assert.match(e['--fonte-titulo'], /Pinyon/);
  assert.match(e['--textura'], /url\("https:\/\/x\/t.webp"\)/);
  assert.deepEqual(estiloDaIdentidade(identidadeVazia('n1'), 'beleza'), {});
});

import { calcularPeriodo, rotuloDoPonto, variacao, somarDias, agruparPara } from './periodos.ts';

test('períodos do faturamento', () => {
  const agora = new Date('2026-12-06T23:30:00Z'); // 20:30 em Fortaleza
  assert.deepEqual(calcularPeriodo('hoje', 'America/Fortaleza', undefined, agora), { inicio: '2026-12-06', fim: '2026-12-06', agrupar: 'hora' });
  assert.deepEqual(calcularPeriodo('semana', 'America/Fortaleza', undefined, agora), { inicio: '2026-11-30', fim: '2026-12-06', agrupar: 'dia' });
  assert.deepEqual(calcularPeriodo('mes', 'America/Fortaleza', undefined, agora), { inicio: '2026-12-01', fim: '2026-12-31', agrupar: 'dia' });
  assert.equal(calcularPeriodo('mes', 'America/Fortaleza', undefined, new Date('2027-02-10T12:00:00Z')).fim, '2027-02-28');
  assert.deepEqual(calcularPeriodo('ano', 'America/Fortaleza', undefined, agora), { inicio: '2026-01-01', fim: '2026-12-31', agrupar: 'mes' });
  assert.deepEqual(calcularPeriodo('periodo', 'America/Fortaleza', { inicio: '2026-12-10', fim: '2026-09-01' }, agora), { inicio: '2026-09-01', fim: '2026-12-10', agrupar: 'semana' });
  assert.equal(agruparPara('2025-01-01', '2026-01-01'), 'mes');
  assert.equal(somarDias('2026-03-01', -1), '2026-02-28');
  assert.equal(rotuloDoPonto('dia', '2026-12-01', 0), '1/12');
  assert.equal(rotuloDoPonto('mes', '2026-11-01', 2), 'jan');
  assert.equal(rotuloDoPonto('hora', '2026-12-06', 14), '14h');
  assert.equal(variacao(150, 100), 50);
  assert.equal(variacao(80, 0), null);
});

import { textosDoNegocio, amostraDeTexto } from './segmentos.ts';
import { arrastarPeca, proporcaoDaCapa, layoutEmUso, layoutParaSalvar } from './capa.ts';

test('textos da página seguem o segmento', () => {
  assert.equal(textosDoNegocio('comida', false).frase, 'Faça seu pedido');
  assert.equal(textosDoNegocio('comida', false).acao, 'Ver pedido');
  assert.equal(textosDoNegocio('moda', false).frase, 'Escolha suas peças');
  assert.equal(textosDoNegocio('barbearia', true).frase, 'Escolha seu horário');
  assert.equal(textosDoNegocio('barbearia', true).exemplos[0].nome, 'Corte');
  assert.equal(textosDoNegocio('beleza', true).exemplos[0].nome, 'Manicure');
  assert.ok(!amostraDeTexto(textosDoNegocio('comida', false)).includes('Manicure'));
});

test('posição na capa: padrão, limites e o que vai para o banco', () => {
  assert.deepEqual(layoutEmUso(null).info, { x: 0, y: 100 });
  assert.deepEqual(layoutEmUso({ logo: { x: 140, y: -3 }, info: 'lixo' }).logo, { x: 100, y: 0 });
  assert.deepEqual(layoutEmUso({ info: 'lixo' }).info, { x: 0, y: 100 });
  assert.equal(layoutParaSalvar({ logo: { x: 0, y: 0 }, foto: { x: 50, y: 50 } }), null);
  assert.deepEqual(layoutParaSalvar({ logo: { x: 50, y: 0 } }), { logo: { x: 50, y: 0 } });
});

test('arrastar logo e informações', () => {
  // área de 300 e peça de 100: sobram 200; andar 100 px = 50%
  assert.deepEqual(arrastarPeca({ x: 0, y: 0 }, 100, 1000, { w: 300, h: 200 }, { w: 100, h: 50 }), { x: 50, y: 100 });
  // peça do tamanho da área não mexe
  assert.deepEqual(arrastarPeca({ x: 0, y: 0 }, 100, 0, { w: 300, h: 200 }, { w: 300, h: 50 }).x, 0);
});

test('capa segue a proporção da foto, dentro dos limites', () => {
  assert.equal(proporcaoDaCapa(0, 0), 0);
  assert.equal(proporcaoDaCapa(1600, 1200), 1.333);
  assert.equal(proporcaoDaCapa(3000, 1000), 1.778); // panorâmica: 16 x 9, o resto aparece desfocado
  assert.equal(proporcaoDaCapa(800, 1600), 0.8); // em pé: 4 x 5
});
