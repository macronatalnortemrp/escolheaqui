// Landing (página inicial). O texto está todo em escolheaqui.html; aqui ficam os celulares, as animações e a personalização.
import '../temas/temas.css';
import './landing.css';
import { brl, telefoneBonito } from '../lib/formatar.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';
import { carregarFontes, FONTES_TITULO } from '../lib/fontes.ts';
import {
  alternar, CONVITE_PADRAO, mensagemExemplo, NEGOCIOS, NUMERO_EXEMPLO, TEMAS, textosDoTema, total, WHATSAPP_VENDAS, type Tema,
} from './exemplos.ts';
import { ESCOLHAS_INICIAIS, guardarMontagem } from './montagem.ts';
import { LETRAS, PALETAS, POSICOES, variaveisDasEscolhas, type Escolhas } from './personalizar.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CERTO = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** Tudo que o visitante digita passa por aqui antes de virar HTML. */
const seguro = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/* Links de WhatsApp */
for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-whats]')) ligarWhatsApp(a, CONVITE_PADRAO);
$('telefone').textContent = `WhatsApp ${telefoneBonito(WHATSAPP_VENDAS)}`;
function ligarWhatsApp(a: HTMLAnchorElement, texto: string) {
  a.href = linkWhatsApp(WHATSAPP_VENDAS, texto);
  a.target = '_blank';
  a.rel = 'noopener';
}

/* Tela do celular */
const escolhidos = Object.fromEntries(TEMAS.map((t) => [t, [...NEGOCIOS[t].escolhidos]])) as Record<Tema, number[]>;

function tela(tema: Tema, op: { tocavel?: boolean; escolhas?: Escolhas } = {}): string {
  const n = NEGOCIOS[tema], t = textosDoTema(tema), e = op.escolhas;
  const estilo = e ? Object.entries(variaveisDasEscolhas(e)).map(([k, v]) => `${k}:${v}`).join(';') : '';
  const itens = n.itens.map((item, i) => {
    const on = escolhidos[tema].includes(i);
    const dentro = `<span><b>${item.nome}</b><small>${item.detalhe}</small></span><b>${brl(item.centavos)}</b>`;
    return op.tocavel
      ? `<button type="button" class="item ${on ? 'on' : ''}" data-item="${i}" aria-pressed="${on}">${dentro}</button>`
      : `<div class="item ${on ? 'on' : ''}">${dentro}</div>`;
  }).join('');
  return `<div class="tela" data-tema="${tema}" style="${seguro(estilo)}">
    <div class="capa ${e?.posicao ?? ''}"><span>${seguro(e?.nome?.trim() || n.nome)}</span><span class="titulo">${seguro(e?.frase?.trim() || t.frase)}</span></div>
    <div class="lista"><span class="titulo">${t.tituloLista}</span>${itens}</div>
    <div class="barra">${t.acao}</div></div>`;
}

/* Abertura: três celulares em leque e dois avisos */
$('leque').innerHTML = (['barbearia', 'beleza', 'comida'] as Tema[]).map((t) => `<div class="fone">${tela(t)}</div>`).join('')
  + `<div class="aviso"><i>${CERTO}</i><span><b>Novo pedido, R$ 43,00</b>Marina, entrega e Pix</span></div>
     <div class="aviso azul"><i>${CERTO}</i><span><b>Corte e barba marcados</b>João, sábado às 14:30</span></div>`;

/* Comparação de conversas */
const CONVERSA: [string, 'minha'?][] = [
  ['Oi, boa noite'], ['Quanto é o hambúrguer?'], ['Oi! R$ 28,00', 'minha'], ['Tem batata?'], ['Tem sim, R$ 15,00', 'minha'],
  ['Entrega aqui no bairro?'], ['Qual o endereço?', 'minha'], ['Aceita Pix?'], ['Oi??'],
];
const marina = mensagemExemplo(NEGOCIOS.comida, [0, 1]);
const htmlMensagem = (m: typeof marina) => `<b>${m.titulo}</b>\n\n${m.itens}\n<b>${m.total}</b>\n\n${m.final}`;
$('hoje').insertAdjacentHTML('beforeend', CONVERSA.map(([t, minha]) => `<div class="msg entra ${minha ?? ''}">${t}</div>`).join('')
  + `<div class="conta">${CONVERSA.length} mensagens<small>e o pedido ainda não fechou</small></div>`);
$('com-pagina').insertAdjacentHTML('beforeend', `<div class="msg entra">${htmlMensagem(marina)}</div><div class="msg entra minha">${NEGOCIOS.comida.resposta}</div>
  <div class="conta">1 mensagem<small>com tudo o que você precisa para preparar</small></div>`);

/* Tipo de negócio: vale para a demonstração e para a personalização */
let tema: Tema = 'comida';
const CLIMA: Record<Tema, string> = { comida: '#FFE9B0', barbearia: '#CFE0D8', beleza: '#F6DEDB', moda: '#E4E3DE' };
const escolhas: Escolhas = { ...ESCOLHAS_INICIAIS };

function pintarTipos() {
  for (const grupo of document.querySelectorAll<HTMLElement>('[data-tipos]')) {
    if (!grupo.children.length) grupo.innerHTML = TEMAS.map((t) => `<button type="button" data-tema-alvo="${t}">${NEGOCIOS[t].tipo}</button>`).join('');
    for (const b of grupo.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.temaAlvo === tema));
  }
}

function pintarDemonstracao() {
  const n = NEGOCIOS[tema], sel = escolhidos[tema];
  $('funciona').style.background = CLIMA[tema];
  $('frente').innerHTML = tela(tema, { tocavel: true });
  $('comanda').dataset.tema = tema;
  $('comanda').innerHTML = `<div><b>${n.agenda ? 'Agendamento' : 'Pedido'} nº ${NUMERO_EXEMPLO}</b><b>${n.nome}</b></div>`
    + sel.map((i) => `<div><span>${n.itens[i].nome}</span><span>${brl(n.itens[i].centavos).replace('R$ ', '')}</span></div>`).join('')
    + `<div class="soma"><span>Total</span><span>${brl(total(n, sel))}</span></div>`;
  $('anotado-titulo').textContent = n.agenda ? 'Serviço, dia e hora, tudo anotado.' : 'Item, preço e pagamento, tudo anotado.';
  $('anotado-texto').textContent = n.agenda
    ? 'O horário fica reservado na hora, e ninguém marca em cima.' : 'O total sai somado, com a entrega e a forma de pagamento.';
  $('conversa-cliente').textContent = n.cliente;
  $('conversa-resposta').textContent = n.resposta;
  $('conversa-pedido').innerHTML = htmlMensagem(mensagemExemplo(n, sel));
}

function pintarPersonalizacao() {
  $('p-fone').innerHTML = tela(tema, { escolhas });
  $<HTMLInputElement>('p-nome').placeholder = NEGOCIOS[tema].nome;
  $<HTMLInputElement>('p-frase').placeholder = textosDoTema(tema).frase;
  marcar('p-paletas', escolhas.paleta ?? -1);
  marcar('p-letras', escolhas.letra ?? -1);
  marcar('p-posicoes', POSICOES.findIndex((p) => p.id === escolhas.posicao));
}
function marcar(id: string, indice: number) {
  [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === indice)));
}

for (const grupo of document.querySelectorAll<HTMLElement>('[data-tipos]')) {
  grupo.addEventListener('click', (ev) => {
    const alvo = (ev.target as HTMLElement).closest('button')?.dataset.temaAlvo;
    if (!alvo) return;
    tema = alvo as Tema;
    pintarTipos(); pintarDemonstracao(); pintarPersonalizacao();
  });
}
$('frente').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-item]');
  if (!b) return;
  escolhidos[tema] = alternar(escolhidos[tema], Number(b.dataset.item));
  pintarDemonstracao(); pintarPersonalizacao();
  $('frente').querySelector<HTMLElement>(`[data-item="${b.dataset.item}"]`)?.focus({ preventScroll: true });
});

/* Controles da personalização */
$('p-paletas').innerHTML = PALETAS.map((p) =>
  `<button type="button" aria-label="${p.nome}" title="${p.nome}">${[p.cores.destaque, p.cores.cartao, p.cores.texto].map((c) => `<i style="background:${c}"></i>`).join('')}</button>`).join('');
$('p-letras').innerHTML = LETRAS.map((f) =>
  `<button type="button" aria-label="Letra ${f.nome}" style="font-family:${seguro(f.familia)};font-weight:${f.peso ?? 400}">Sua marca</button>`).join('');
$('p-posicoes').innerHTML = POSICOES.map((p) => `<button type="button">${p.nome}</button>`).join('');
$('n-letras').textContent = `${FONTES_TITULO.length} letras de título`;

function aoEscolher(id: string, usar: (i: number) => void) {
  $(id).addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (!b) return;
    usar([...$(id).children].indexOf(b));
    pintarPersonalizacao();
  });
}
// Tocar de novo na mesma cor ou letra volta para a do tipo de negócio
aoEscolher('p-paletas', (i) => { escolhas.paleta = escolhas.paleta === i ? null : i; });
aoEscolher('p-letras', (i) => { escolhas.letra = escolhas.letra === i ? null : i; });
aoEscolher('p-posicoes', (i) => { escolhas.posicao = POSICOES[i].id; });
$<HTMLInputElement>('p-nome').addEventListener('input', (ev) => { escolhas.nome = (ev.target as HTMLInputElement).value; pintarPersonalizacao(); });
$<HTMLInputElement>('p-frase').addEventListener('input', (ev) => { escolhas.frase = (ev.target as HTMLInputElement).value; pintarPersonalizacao(); });

/* O cadastro recebe o que foi montado. Quem vai direto pelo preço, sem mexer em nada, começa em branco. */
let mexeu = false;
for (const tipo of ['input', 'click']) $('personalize').addEventListener(tipo, (ev) => { mexeu ||= (ev.target as HTMLElement).closest('input, button') !== null; });
for (const a of document.querySelectorAll('a[href="/cadastro"]')) {
  a.addEventListener('click', () => { if (mexeu || a.id === 'p-chamada') guardarMontagem({ tema, escolhas }); });
}

/* Painel do dono */
const SEMANA = [180, 240, 210, 320, 460, 610, 390];
const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
$('colunas').innerHTML = SEMANA.map((_, i) => `<div class="${DIAS[i] === 'sáb' ? 'maior' : ''}"><i></i>${DIAS[i]}</div>`).join('');
$('selos').innerHTML = Array.from({ length: 10 }, (_, i) => `<i><span>${i + 1}</span>${CERTO}</i>`).join('');

/* O que acontece uma vez, quando aparece na tela */
function aoVer(el: HTMLElement, fazer: () => void, margem = '0px', limiar = 0.3) {
  const obs = new IntersectionObserver((lista) => {
    if (!lista.some((e) => e.isIntersecting)) return;
    obs.disconnect();
    fazer();
  }, { threshold: limiar, rootMargin: margem });
  obs.observe(el);
}
const emSerie = (els: Element[], ms: number, espera = 0) =>
  els.forEach((e, i) => setTimeout(() => e.classList.add('visto'), calmo ? 0 : espera + i * ms));

aoVer($('personalize'), () => carregarFontes(LETRAS), '800px', 0);
aoVer($('hoje'), () => emSerie([...$('hoje').querySelectorAll('.entra')], 330));
aoVer($('com-pagina'), () => emSerie([...$('com-pagina').querySelectorAll('.entra')], 900, 900));
aoVer($('fidelidade'), () => emSerie([...$('selos').children].slice(0, 8), 170));
aoVer($('faturamento'), () => {
  const maior = Math.max(...SEMANA), soma = SEMANA.reduce((a, b) => a + b);
  [...$('colunas').querySelectorAll('i')].forEach((c, i) => { c.style.height = `${(SEMANA[i] / maior) * 150}px`; });
  if (calmo) return;
  const inicio = performance.now();
  const contar = (agora: number) => {
    const k = Math.min(1, (agora - inicio) / 1000);
    $('total-semana').textContent = `R$ ${Math.round(soma * (1 - (1 - k) ** 3)).toLocaleString('pt-BR')}`;
    if (k < 1) requestAnimationFrame(contar);
  };
  requestAnimationFrame(contar);
});

/* Cenas guiadas pela rolagem. O laço para sozinho quando nada mais se move. */
const limitar = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
const suave = (x: number) => x * x * (3 - 2 * x);
const entre = (a: number, b: number, k: number) => a + (b - a) * k;
const falas = [...document.querySelectorAll<HTMLElement>('.fala')];
const leque = [...$('leque').children] as HTMLElement[];

function mostrar(e: HTMLElement, visivel: number, y: number) {
  e.style.opacity = String(visivel);
  e.style.visibility = visivel < 0.02 ? 'hidden' : 'visible';
  e.style.transform = `translateY(${y}px)`;
}

function desenharAbertura(aberto: number, rolado: number) {
  const cel = innerWidth <= 820, a = 1 - (1 - aberto) ** 3, x = cel ? 165 : 330, baixo = cel ? 70 : 64;
  const lateral = (lado: number) =>
    `translate3d(${lado * (x * a + rolado * 60)}px, ${entre(260, baixo, a) - rolado * 50}px, ${-160 * a}px) rotateY(${lado * -26 * a}deg) rotateZ(${lado * 7 * a}deg)`;
  leque[0].style.transform = lateral(-1);
  leque[1].style.transform = lateral(1);
  leque[2].style.transform = `translate3d(0, ${entre(300, 0, a) - rolado * 130}px, 60px) rotateX(${entre(24, 0, a)}deg)`;
  leque[3].style.transform = `translate(${cel ? -205 : -385}px, ${(cel ? 215 : 150) - rolado * 190}px)`;
  leque[4].style.transform = `translate(${cel ? -20 : 140}px, ${(cel ? 292 : 62) - rolado * 250}px)`;
}

function desenharDemonstracao(progresso: number) {
  // Sem animação: três quadros parados
  const p = calmo ? (progresso < 0.25 ? 0 : progresso < 0.6 ? 0.45 : 1) : progresso;
  const cena = $('cena'), cel = innerWidth <= 820;
  const escala = Math.min(1, (cena.clientHeight - (cel ? 20 : 70)) / 640, cena.clientWidth / 330);
  const sai = suave(limitar(p, 0.14, 0.38)), gira = suave(limitar(p, 0.5, 0.8));
  mostrar(falas[0], 1 - limitar(p, 0.12, 0.2), -50 * limitar(p, 0.12, 0.2));
  mostrar(falas[1], limitar(p, 0.22, 0.3) * (1 - limitar(p, 0.56, 0.62)), 40 * (1 - limitar(p, 0.22, 0.3)) - 50 * limitar(p, 0.56, 0.62));
  mostrar(falas[2], limitar(p, 0.63, 0.72), 40 * (1 - limitar(p, 0.63, 0.72)));
  $('corpo').style.transform = `scale(${escala * (1 - 0.14 * Math.sin(gira * Math.PI))}) rotateY(${entre(-14, -8, sai) + gira * 188}deg) rotateX(${entre(5, 3, sai) * (1 - gira)}deg)`;
  $('comanda').style.transform = `translateY(${entre(entre(190, 0, sai), -90, gira) * escala}px) scale(${escala * entre(entre(0.7, 1.2, sai), 0.9, gira)}) rotate(${-6 * sai * (1 - gira)}deg)`;
  $('comanda').style.opacity = String(limitar(p, 0.13, 0.19) * (1 - limitar(p, 0.7, 0.78)));
  $('conversa-resposta').style.opacity = String(limitar(p, 0.86, 0.92));
  $('frente').inert = p > 0.2;
}

let aberto = calmo ? 1 : 0, rolado = 0, progresso = 0, quadro = 0, comeco = 0;
function passo(agora: number) {
  quadro = 0;
  comeco ||= agora;
  let mexendo = false;
  const seguir = (atual: number, alvo: number, k: number) => {
    if (calmo || Math.abs(alvo - atual) < 0.0005) return alvo;
    mexendo = true;
    return atual + (alvo - atual) * k;
  };
  if (aberto < 1) { aberto = Math.min(1, (agora - comeco) / 1300); mexendo = true; }
  const trilho = $('funciona');
  progresso = seguir(progresso, limitar(-trilho.getBoundingClientRect().top, 0, trilho.offsetHeight - innerHeight), 0.13);
  rolado = seguir(rolado, calmo ? 0 : limitar(scrollY, 0, innerHeight), 0.16);
  desenharAbertura(aberto, rolado);
  desenharDemonstracao(progresso);
  if (mexendo) pedirQuadro();
}
function pedirQuadro() { if (!quadro) quadro = requestAnimationFrame(passo); }

pintarTipos(); pintarDemonstracao(); pintarPersonalizacao();
addEventListener('scroll', pedirQuadro, { passive: true });
addEventListener('resize', pedirQuadro);
pedirQuadro();
