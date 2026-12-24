// Página pública de pedidos: escolheaqui.pages.dev/<slug> (loja de roupa, lanchonete...)
// Fluxo: catálogo → produto (cor, tamanho, adicionais) → sacola (entrega, pagamento, dados) → pedido feito (envio no WhatsApp).
// A sacola fica guardada no aparelho; o preço final é sempre o que o banco calcular (criar_pedido).
import { useEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { fazerPedido, type DadosLoja } from '../lib/api.ts';
import { brl, numeroPedido, soDigitos } from '../lib/formatar.ts';
import { paraCentavos } from '../lib/painel.ts';
import { pixCopiaECola } from '../lib/pix.ts';
import { mensagemDeErro } from '../lib/supabase.ts';
import { linkWhatsApp, mensagemPedido, type PedidoCriado } from '../lib/whatsapp.ts';
import {
  acharVariacao, adicionar, coresETamanhos, detalhesDaLinha, esgotada, faltaEscolher, limparSacola, precoBase,
  precoUnitario, quantidadeTotal, subtotal, taxaDoBairro, type LinhaSacola, type Produto,
} from '../lib/sacola.ts';
import { BarraFlutuante } from '../componentes/BarraFlutuante.tsx';
import { Capa } from '../componentes/Capa.tsx';
import { TelaCartao, FaixaFidelidade, PremioNaConta } from '../componentes/Fidelidade.tsx';
import { descontoDoPremio, unidadeDo } from '../lib/fidelidade.ts';
import { useCartao } from '../lib/useCartao.ts';
import { textosDoNegocio } from '../lib/segmentos.ts';
import { Escolha } from '../componentes/Escolha.tsx';
import { GrupoOpcoes } from '../componentes/GrupoOpcoes.tsx';
import { Quantidade } from '../componentes/Quantidade.tsx';
import { Talao } from '../componentes/Talao.tsx';

type Etapa = 'cartao' | 'catalogo' | 'produto' | 'sacola' | 'enviado';
type Pagamento = 'pix' | 'cartao' | 'dinheiro';

const NOME_PAGAMENTO: Record<Pagamento, string> = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
const OUTRO_BAIRRO = '__outro__';

const Voltar = ({ aoClicar }: { aoClicar: () => void }) => (
  <button type="button" className="voltar" aria-label="Voltar" onClick={aoClicar}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>
);

const semCentavos = (c: number) => brl(c).replace('R$ ', '');

function lerGuardado<T>(chave: string, padrao: T): T {
  try {
    const t = localStorage.getItem(chave);
    return t ? (JSON.parse(t) as T) : padrao;
  } catch { return padrao; }
}
function guardar(chave: string, valor: unknown) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* modo anônimo: segue sem guardar */ }
}

/** Preço com a promoção: o antigo riscado ao lado */
function Preco({ p }: { p: Produto }) {
  return (
    <span className="preco">
      {p.preco_promo_centavos !== null && <s>{brl(p.preco_centavos)}</s>}
      <strong>{p.variacoes.some((v) => v.preco_extra_centavos > 0) ? 'a partir de ' : ''}{brl(precoBase(p) + Math.min(0, ...p.variacoes.map((v) => v.preco_extra_centavos)))}</strong>
    </span>
  );
}

const tudoEsgotado = (p: Produto) => p.variacoes.length > 0 && p.variacoes.every((v) => esgotada(v));

// ------------------------------------------------------------------ produto
function TelaProduto({ p, comida, pedeObs, aoAdicionar, aoVoltar }: {
  p: Produto;
  comida: boolean;
  pedeObs: boolean;
  aoAdicionar: (l: Omit<LinhaSacola, 'chave'>) => void;
  aoVoltar: () => void;
}) {
  const { cores, tamanhos } = useMemo(() => coresETamanhos(p.variacoes), [p.variacoes]);
  const [cor, setCor] = useState<string | null>(cores.length === 1 ? cores[0] : null);
  const [tamanho, setTamanho] = useState<string | null>(tamanhos.length === 1 ? tamanhos[0] : null);
  const [opcoes, setOpcoes] = useState<Record<string, string[]>>({});
  const [obs, setObs] = useState('');
  const [qtd, setQtd] = useState(1);
  const [erro, setErro] = useState('');
  const [foto, setFoto] = useState(0);

  const variacao = p.variacoes.length ? acharVariacao(p.variacoes, cores.length ? cor : null, tamanhos.length ? tamanho : null) : null;
  const escolhidas = Object.values(opcoes).flat();
  const falta = faltaEscolher(p, variacao?.id ?? null, escolhidas);
  const maximo = Math.min(99, variacao?.estoque ?? 99);
  const unit = precoUnitario(p, variacao?.id ?? null, escolhidas);

  useEffect(() => { setErro(''); }, [cor, tamanho, opcoes]);
  useEffect(() => { if (qtd > maximo && maximo > 0) setQtd(maximo); }, [maximo, qtd]);

  // Um tamanho fica riscado quando não existe na cor escolhida ou acabou
  const tamanhoDisponivel = (t: string) => {
    const v = acharVariacao(p.variacoes, cores.length ? cor : null, t);
    return cores.length && !cor ? p.variacoes.some((x) => x.tamanho === t && !esgotada(x)) : !!v && !esgotada(v);
  };
  const corDisponivel = (c: string) => p.variacoes.some((x) => x.cor === c && !esgotada(x));

  const rolarFoto = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setFoto(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };

  function confirmar() {
    if (falta) return setErro(falta);
    aoAdicionar({ item_id: p.id, variacao_id: variacao?.id ?? null, opcoes: escolhidas, observacao: obs, quantidade: qtd });
  }

  return (
    <div className="pagina">
      <div className="topo"><Voltar aoClicar={aoVoltar} /></div>
      {p.fotos.length > 0 && (
        <div className="galeria-caixa">
          <div className="galeria" onScroll={rolarFoto}>
            {p.fotos.map((u, i) => <img key={u} src={u} alt={i === 0 ? p.nome : `${p.nome}, foto ${i + 1}`} loading={i ? 'lazy' : 'eager'} />)}
          </div>
          {p.fotos.length > 1 && (
            <div className="pontos" aria-hidden="true">{p.fotos.map((u, i) => <span key={u} className={i === foto ? 'ativo' : ''} />)}</div>
          )}
        </div>
      )}
      <div className="conteudo">
        <div className="produto-cabeca">
          <h1 className="titulo produto-titulo">{p.nome}</h1>
          <Preco p={p} />
          {p.descricao && <p className="produto-descricao">{p.descricao}</p>}
        </div>

        {cores.length > 0 && (
          <fieldset className="grupo">
            <legend><span>Cor{cor ? `: ${cor}` : ''}</span></legend>
            <div className="escolhas">
              {cores.map((c) => (
                <Escolha key={c} selecionado={cor === c} desabilitado={!corDisponivel(c)} rotulo={corDisponivel(c) ? undefined : `${c}, esgotada`}
                  aoEscolher={() => { setCor(c); if (tamanho && !acharVariacao(p.variacoes, c, tamanho)) setTamanho(null); }}>{c}</Escolha>
              ))}
            </div>
          </fieldset>
        )}
        {tamanhos.length > 0 && (
          <fieldset className="grupo">
            <legend><span>Tamanho</span></legend>
            <div className="escolhas">
              {tamanhos.map((t) => (
                <Escolha key={t} selecionado={tamanho === t} desabilitado={!tamanhoDisponivel(t)} rotulo={tamanhoDisponivel(t) ? undefined : `${t}, esgotado`}
                  aoEscolher={() => setTamanho(t)}>{t}</Escolha>
              ))}
            </div>
          </fieldset>
        )}
        {variacao && variacao.estoque !== null && variacao.estoque > 0 && variacao.estoque <= 3 && (
          <p className="aviso-suave">{variacao.estoque === 1 ? 'Última peça' : `Últimas ${variacao.estoque} peças`} nessa opção.</p>
        )}

        {p.grupos.map((g) => (
          <GrupoOpcoes key={g.id} nome={g.nome} min={g.min} max={g.max} opcoes={g.opcoes}
            escolhidas={opcoes[g.id] ?? []} aoMudar={(ids) => setOpcoes((o) => ({ ...o, [g.id]: ids }))} />
        ))}

        {pedeObs && (
          <label className="campo">Alguma observação? (opcional)
            <input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={140} placeholder={comida ? 'Ex.: sem cebola' : 'Ex.: é para presente'} />
          </label>
        )}

        <div className="linha-quantidade">
          <span className="rotulo">Quantidade</span>
          <Quantidade valor={qtd} aoMudar={setQtd} max={Math.max(1, maximo)} />
        </div>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
      <BarraFlutuante
        rotulo={falta ?? `${qtd} × ${p.nome}`}
        valor={brl(unit * qtd)}
        acao={comida ? 'Adicionar' : 'Pôr na sacola'}
        aoClicar={confirmar}
      />
    </div>
  );
}

// ------------------------------------------------------------------ página
export function Loja({ dados }: { dados: DadosLoja }) {
  const { negocio, categorias, produtos } = dados;
  const comida = negocio.tema === 'comida';
  const grade = !comida;
  const pedeObs = negocio.recursos.observacao_item !== false && comida;
  const entregaCfg = negocio.entrega;
  const formas = negocio.formas_pagamento.length ? negocio.formas_pagamento : (['pix', 'cartao', 'dinheiro'] as Pagamento[]);
  const chaveSacola = `ea:sacola:${negocio.slug}`;
  const nomeSacola = comida ? 'pedido' : 'sacola';

  const unidade = unidadeDo(negocio);
  const cartao = useCartao(negocio.slug, () => setEtapa('cartao'));
  const [etapa, setEtapa] = useState<Etapa>(cartao.veioDoLink ? 'cartao' : 'catalogo');
  const [aberto, setAberto] = useState<Produto | null>(null);
  const [sacola, setSacola] = useState<LinhaSacola[]>(() => limparSacola(lerGuardado(chaveSacola, []), produtos));
  const [aviso, setAviso] = useState('');
  const salvo = lerGuardado<{ nome?: string; tel?: string; endereco?: string; bairro?: string }>('ea:cliente', {});
  const [tipoEntrega, setTipoEntrega] = useState<'retirada' | 'entrega'>(entregaCfg.retirada ? 'retirada' : 'entrega');
  const [bairro, setBairro] = useState(() => {
    if (!salvo.bairro) return '';
    return entregaCfg.taxas.length && !entregaCfg.taxas.some((t) => t.bairro.toLowerCase() === salvo.bairro!.toLowerCase()) ? OUTRO_BAIRRO : salvo.bairro;
  });
  const [bairroLivre, setBairroLivre] = useState(salvo.bairro ?? '');
  const [endereco, setEndereco] = useState(salvo.endereco ?? '');
  const [pagamento, setPagamento] = useState<Pagamento | null>(formas.length === 1 ? formas[0] : null);
  const [troco, setTroco] = useState('');
  const [nome, setNome] = useState(salvo.nome ?? '');
  const [tel, setTel] = useState(salvo.tel ?? '');
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [pedido, setPedido] = useState<{ criado: PedidoCriado; bairro: string; endereco: string; troco?: number; obs: string; nome: string; tel: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [categoriaAtiva, setCategoriaAtiva] = useState<string | null>(null);
  const secoes = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => { guardar(chaveSacola, sacola); }, [sacola, chaveSacola]);
  useEffect(() => { setErro(''); }, [nome, tel, endereco, bairro, bairroLivre, pagamento, tipoEntrega]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 2600); return () => clearTimeout(t); }, [aviso]);

  // O botão "voltar" do celular volta uma tela dentro da página, em vez de sair dela
  useEffect(() => {
    const aoVoltar = (e: PopStateEvent) => {
      const destino = (e.state?.etapa as Etapa | undefined) ?? 'catalogo';
      setEtapa(destino === 'enviado' ? 'catalogo' : destino);
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);
  const ir = (e: Etapa) => {
    setErro('');
    if (e === 'catalogo') window.history.replaceState(null, '', window.location.pathname);
    else window.history.pushState({ etapa: e }, '', window.location.pathname);
    setEtapa(e);
    window.scrollTo(0, 0);
  };
  const voltar = () => (window.history.state?.etapa ? window.history.back() : ir('catalogo'));

  // Seções do catálogo: categorias que têm produto, na ordem do dono; o que não tem categoria vai no fim
  const grupos = useMemo(() => {
    const lista = categorias
      .map((c) => ({ id: c.id, nome: c.nome, itens: produtos.filter((p) => p.categoria_id === c.id) }))
      .filter((g) => g.itens.length);
    const soltos = produtos.filter((p) => !p.categoria_id || !categorias.some((c) => c.id === p.categoria_id));
    if (soltos.length) lista.push({ id: 'outros', nome: lista.length ? 'Outros' : comida ? 'Cardápio' : 'Peças', itens: soltos });
    return lista;
  }, [categorias, produtos, comida]);

  const qtdTotal = quantidadeTotal(sacola);
  const sub = subtotal(sacola, produtos);
  const nomeBairro = bairro === OUTRO_BAIRRO || !entregaCfg.taxas.length ? bairroLivre : bairro;
  const taxa = tipoEntrega === 'entrega' ? taxaDoBairro(entregaCfg, nomeBairro) : 0;
  const desconto = cartao.premio && cartao.usando ? descontoDoPremio(cartao.premio, sub) : 0;
  const total = sub - desconto + taxa;
  const tituloPapel = comida ? 'Comanda' : 'Pedido';
  const taxas = entregaCfg.taxas.map((t) => t.taxa_centavos).concat(entregaCfg.taxa_padrao_centavos);
  const [taxaMin, taxaMax] = [Math.min(...taxas), Math.max(...taxas)];

  function abrir(p: Produto) {
    setAberto(p);
    ir('produto');
  }

  function linhasDoTalao() {
    return sacola.map((l) => {
      const p = produtos.find((x) => x.id === l.item_id)!;
      return {
        texto: `${l.quantidade}× ${p.nome}`,
        valor: semCentavos(precoUnitario(p, l.variacao_id, l.opcoes) * l.quantidade),
        detalhes: [detalhesDaLinha(p, l).join(', '), l.observacao ? `obs.: ${l.observacao}` : ''].filter(Boolean),
      };
    });
  }

  async function enviar() {
    if (!sacola.length) return setErro(`Seu ${nomeSacola} está vazio.`);
    if (tipoEntrega === 'entrega') {
      if (!nomeBairro.trim()) return setErro('Escolha ou digite o bairro.');
      if (endereco.trim().length < 6) return setErro('Digite o endereço: rua, número e complemento.');
    }
    if (!pagamento) return setErro('Escolha a forma de pagamento.');
    let trocoCentavos: number | undefined;
    if (pagamento === 'dinheiro' && troco.trim()) {
      const t = paraCentavos(troco);
      if (t === null) return setErro('Valor do troco inválido. Exemplo: 100 ou 50,00.');
      if (t < total) return setErro(`O troco precisa ser para um valor maior que o total (${brl(total)}).`);
      trocoCentavos = t;
    }
    if (nome.trim().length < 2) return setErro('Digite seu nome.');
    if (soDigitos(tel).length < 10) return setErro('Digite seu WhatsApp com DDD.');

    setEnviando(true);
    setErro('');
    try {
      const criado = await fazerPedido(negocio.slug, {
        itens: sacola.map((l) => ({ item_id: l.item_id, variacao_id: l.variacao_id, quantidade: l.quantidade, opcoes: l.opcoes, observacao: l.observacao || undefined })),
        entrega: tipoEntrega,
        bairro: tipoEntrega === 'entrega' ? nomeBairro.trim() : undefined,
        endereco: tipoEntrega === 'entrega' ? endereco.trim() : undefined,
        pagamento,
        troco_para_centavos: trocoCentavos,
        observacao: obs.trim() || undefined,
        cliente_nome: nome.trim(),
        cliente_tel: tel.trim(),
        ...cartao.paraEnviar(),
      });
      cartao.recarregar();
      guardar('ea:cliente', { nome: nome.trim(), tel: tel.trim(), endereco: endereco.trim(), bairro: nomeBairro.trim() });
      setPedido({ criado, bairro: nomeBairro.trim(), endereco: endereco.trim(), troco: trocoCentavos, obs: obs.trim(), nome: nome.trim(), tel: tel.trim() });
      setSacola([]);
      setObs('');
      window.history.replaceState({ etapa: 'enviado' }, '', window.location.pathname);
      setEtapa('enviado');
      window.scrollTo(0, 0);
    } catch (e) {
      setErro(mensagemDeErro(e as { message?: string }));
      cartao.recarregar();
    } finally {
      setEnviando(false);
    }
  }

  // ---------------------------------------------------------------- telas
  if (etapa === 'cartao') {
    return <TelaCartao estado={cartao} programa={dados.programa} unidade={unidade} fuso={negocio.fuso}
      acao={comida ? 'Fazer pedido' : 'Ver as peças'} aoSair={voltar} />;
  }

  if (etapa === 'produto' && aberto) {
    return (
      <TelaProduto key={aberto.id} p={aberto} comida={comida} pedeObs={pedeObs} aoVoltar={voltar}
        aoAdicionar={(l) => {
          setSacola((s) => adicionar(s, l));
          setAviso(`${aberto.nome} ${comida ? 'adicionado ao pedido' : 'na sacola'}.`);
          voltar();
        }} />
    );
  }

  if (etapa === 'sacola') {
    return (
      <div className="pagina">
        <div className="topo"><Voltar aoClicar={voltar} /></div>
        <form className="conteudo" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
          <h1 className="titulo pagina-titulo">{comida ? 'Seu pedido' : 'Sua sacola'}</h1>
          {sacola.length === 0 && <p className="vazio">Nada por aqui ainda. Volte e escolha {comida ? 'o que vai pedir' : 'suas peças'}.</p>}
          <ul className="linhas-sacola">
            {sacola.map((l) => {
              const p = produtos.find((x) => x.id === l.item_id)!;
              const v = p.variacoes.find((x) => x.id === l.variacao_id);
              const detalhes = detalhesDaLinha(p, l);
              return (
                <li key={l.chave} className="linha-sacola">
                  {p.fotos[0] && <img src={p.fotos[0]} alt="" />}
                  <div className="linha-sacola-texto">
                    <strong>{p.nome}</strong>
                    {detalhes.length > 0 && <small>{detalhes.join(', ')}</small>}
                    {l.observacao && <small>Obs.: {l.observacao}</small>}
                    <span>{brl(precoUnitario(p, l.variacao_id, l.opcoes) * l.quantidade)}</span>
                  </div>
                  <div className="linha-sacola-acoes">
                    <Quantidade valor={l.quantidade} max={Math.min(99, v?.estoque ?? 99)}
                      aoMudar={(n) => setSacola((s) => s.map((x) => (x.chave === l.chave ? { ...x, quantidade: n } : x)))} />
                    <button type="button" className="link-discreto" onClick={() => setSacola((s) => s.filter((x) => x.chave !== l.chave))}>Tirar</button>
                  </div>
                </li>
              );
            })}
          </ul>
          <button type="button" className="botao secundario" onClick={voltar}>{sacola.length ? 'Escolher mais' : 'Ver o catálogo'}</button>

          {sacola.length > 0 && (
            <>
              {entregaCfg.retirada && entregaCfg.entrega && (
                <div className="alternar" role="group" aria-label="Como receber">
                  <button type="button" aria-pressed={tipoEntrega === 'retirada'} onClick={() => setTipoEntrega('retirada')}>Retirar no local</button>
                  <button type="button" aria-pressed={tipoEntrega === 'entrega'} onClick={() => setTipoEntrega('entrega')}>Receber em casa</button>
                </div>
              )}
              {tipoEntrega === 'retirada' && (
                <p className="aviso-suave">Retirada{negocio.endereco ? ` em ${negocio.endereco}` : ' no local'}.</p>
              )}
              {tipoEntrega === 'entrega' && (
                <div className="bloco">
                  {entregaCfg.taxas.length > 0 ? (
                    <label className="campo">Bairro
                      <select value={bairro} onChange={(e) => setBairro(e.target.value)}>
                        <option value="">Escolha o bairro</option>
                        {entregaCfg.taxas.map((t) => (
                          <option key={t.bairro} value={t.bairro}>{t.bairro} · {t.taxa_centavos ? brl(t.taxa_centavos) : 'grátis'}</option>
                        ))}
                        <option value={OUTRO_BAIRRO}>Outro bairro · {entregaCfg.taxa_padrao_centavos ? brl(entregaCfg.taxa_padrao_centavos) : 'grátis'}</option>
                      </select>
                    </label>
                  ) : null}
                  {(bairro === OUTRO_BAIRRO || !entregaCfg.taxas.length) && (
                    <label className="campo">{entregaCfg.taxas.length ? 'Qual bairro?' : 'Bairro'}
                      <input value={bairroLivre} onChange={(e) => setBairroLivre(e.target.value)} autoComplete="address-level3" />
                    </label>
                  )}
                  <label className="campo">Endereço
                    <input value={endereco} onChange={(e) => setEndereco(e.target.value)} autoComplete="street-address" placeholder="Rua, número, complemento" />
                  </label>
                  {entregaCfg.tempo && <p className="aviso-suave">Entrega em {entregaCfg.tempo}.</p>}
                </div>
              )}

              <fieldset className="grupo">
                <legend><span>Pagamento</span></legend>
                <div className="escolhas">
                  {formas.map((f) => <Escolha key={f} selecionado={pagamento === f} aoEscolher={() => setPagamento(f)}>{NOME_PAGAMENTO[f]}</Escolha>)}
                </div>
                {pagamento === 'pix' && <p className="aviso-suave">O código do Pix aparece depois que você fizer o pedido.</p>}
                {pagamento === 'cartao' && <p className="aviso-suave">Pagamento na {tipoEntrega === 'entrega' ? 'entrega' : 'retirada'}, na maquininha.</p>}
              </fieldset>
              {pagamento === 'dinheiro' && (
                <label className="campo">Troco para quanto? (opcional)
                  <input value={troco} onChange={(e) => setTroco(e.target.value)} inputMode="decimal" placeholder="Ex.: 100" />
                </label>
              )}

              <div className="duas">
                <label className="campo">Seu nome<input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" /></label>
                <label className="campo">WhatsApp<input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(84) 99999-0000" /></label>
              </div>
              <label className="campo">Algum recado? (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={200} /></label>

              {cartao.premio && <PremioNaConta premio={cartao.premio} usando={cartao.usando} fuso={negocio.fuso} aoMudar={(v) => { setErro(''); cartao.setUsando(v); }} />}
              <Talao
                titulo={tituloPapel}
                negocio={negocio.nome}
                linhas={[
                  ...linhasDoTalao(),
                  ...(tipoEntrega === 'entrega' ? [{ texto: `Entrega${nomeBairro ? ` (${nomeBairro})` : ''}`, valor: taxa ? semCentavos(taxa) : 'grátis' }] : []),
                  ...(desconto ? [{ texto: 'Prêmio da fidelidade', valor: `−${semCentavos(desconto)}` }] : []),
                ]}
                total={brl(total)}
              />
              {erro && <p className="erro" role="alert">{erro}</p>}
              <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Enviando…' : `Fazer pedido · ${brl(total)}`}</button>
              <p className="aviso-suave centro">Depois você manda o pedido para {negocio.nome} no WhatsApp.</p>
            </>
          )}
        </form>
      </div>
    );
  }

  if (etapa === 'enviado' && pedido) {
    const { criado } = pedido;
    const texto = mensagemPedido(criado, {
      nome: pedido.nome, telefone: pedido.tel, endereco: pedido.endereco, bairro: pedido.bairro,
      observacao: pedido.obs, trocoParaCentavos: pedido.troco,
    }, `${window.location.origin}/painel?aba=pedidos`);
    const pix = criado.pagamento === 'pix' && negocio.pix_chave && criado.total_centavos > 0
      ? (negocio.pix_nome && negocio.pix_cidade
        ? pixCopiaECola({ chave: negocio.pix_chave, nome: negocio.pix_nome, cidade: negocio.pix_cidade, valorCentavos: criado.total_centavos, identificador: `PED${numeroPedido(criado.numero)}` })
        : null)
      : null;
    const copiar = async (t: string) => {
      try { await navigator.clipboard.writeText(t); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* o texto continua na tela para copiar à mão */ }
    };
    return (
      <div className="pagina reservado">
        <div className="conteudo">
          <h1 className="titulo pagina-titulo">Pedido feito</h1>
          <p className="texto-claro">Falta um passo: envie o pedido para {negocio.nome} no WhatsApp.</p>
          <div className="papel-inclinado">
            <Talao
              titulo={tituloPapel}
              numero={criado.numero}
              negocio={negocio.nome}
              linhas={[
                ...criado.itens.map((i) => ({
                  texto: `${i.quantidade}× ${i.nome}`,
                  valor: semCentavos(i.total_centavos),
                  detalhes: [[i.variacao, ...i.opcoes.map((o) => o.toLowerCase())].filter(Boolean).join(', '), i.observacao ? `obs.: ${i.observacao}` : ''].filter(Boolean),
                })),
                ...(criado.entrega === 'entrega' ? [{ texto: 'Entrega', valor: criado.taxa_centavos ? semCentavos(criado.taxa_centavos) : 'grátis' }] : []),
                ...(criado.desconto_centavos ? [{ texto: 'Prêmio da fidelidade', valor: `−${semCentavos(criado.desconto_centavos)}` }] : []),
              ]}
              total={brl(criado.total_centavos)}
            />
          </div>
          <a className="botao whatsapp" href={linkWhatsApp(negocio.whatsapp, texto)} target="_blank" rel="noopener">
            Enviar pedido no WhatsApp
          </a>
          {criado.pagamento === 'pix' && negocio.pix_chave && criado.total_centavos > 0 && (
            <section className="caixa-pix">
              <strong>Pague com Pix: {brl(criado.total_centavos)}</strong>
              {pix ? (
                <>
                  <span>Copie o código e cole no app do seu banco, em Pix copia e cola.</span>
                  <code>{pix}</code>
                  <button type="button" className="botao secundario" onClick={() => copiar(pix)}>{copiado ? 'Código copiado' : 'Copiar código Pix'}</button>
                </>
              ) : (
                <>
                  <span>Chave Pix:</span>
                  <code>{negocio.pix_chave}</code>
                  <button type="button" className="botao secundario" onClick={() => copiar(negocio.pix_chave!)}>{copiado ? 'Chave copiada' : 'Copiar chave Pix'}</button>
                </>
              )}
              <span>Depois mande o comprovante na mesma conversa.</span>
            </section>
          )}
          <button type="button" className="link-claro" onClick={() => { setPedido(null); ir('catalogo'); }}>Fazer outro pedido</button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- catálogo
  return (
    <div className="pagina">
      <Capa nome={negocio.nome} identidade={dados.identidade} endereco={negocio.endereco} tituloPadrao={textosDoNegocio(negocio.tema, false).frase} />
      <div className="conteudo">
        <FaixaFidelidade programa={dados.programa} cartao={cartao.cartao} unidade={unidade} aoAbrir={() => ir('cartao')} />
        {(entregaCfg.entrega || entregaCfg.retirada) && (
          <ul className="info-entrega">
            {entregaCfg.entrega && <li>Entrega {taxaMax === 0 ? 'grátis' : taxaMin === taxaMax ? brl(taxaMax) : `de ${brl(taxaMin)} a ${brl(taxaMax)}`}</li>}
            {entregaCfg.entrega && entregaCfg.tempo && <li>{entregaCfg.tempo}</li>}
            {entregaCfg.retirada && <li>Retirada no local</li>}
            <li>{formas.map((f) => NOME_PAGAMENTO[f]).join(', ')}</li>
          </ul>
        )}
        {aviso && <p className="aviso-ok" role="status">{aviso}</p>}
        {grupos.length > 1 && (
          <nav className="faixa faixa-categorias" aria-label="Categorias">
            {grupos.map((g) => (
              <Escolha key={g.id} selecionado={categoriaAtiva === g.id}
                aoEscolher={() => { setCategoriaAtiva(g.id); secoes.current[g.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
                {g.nome}
              </Escolha>
            ))}
          </nav>
        )}
        {grupos.length === 0 && <p className="vazio">{comida ? 'O cardápio está sendo montado.' : 'As peças estão sendo cadastradas.'} Volte daqui a pouco.</p>}
        {grupos.map((g) => (
          <section key={g.id} className="secao-produtos" ref={(el) => { secoes.current[g.id] = el; }}>
            <h2 className="titulo secao-titulo">{g.nome}</h2>
            <div className={grade ? 'produtos grade' : 'produtos lista'}>
              {g.itens.map((p) => {
                const naSacola = sacola.filter((l) => l.item_id === p.id).reduce((s, l) => s + l.quantidade, 0);
                const acabou = tudoEsgotado(p);
                return (
                  <button key={p.id} type="button" className={`produto${acabou ? ' esgotado' : ''}`} onClick={() => abrir(p)}>
                    {p.fotos[0] ? <img src={p.fotos[0]} alt="" loading="lazy" /> : grade ? <span className="sem-foto" aria-hidden="true">{p.nome.slice(0, 1)}</span> : null}
                    <span className="produto-texto">
                      <span className="produto-nome">{p.nome}</span>
                      {!grade && p.descricao && <small>{p.descricao}</small>}
                      <Preco p={p} />
                      {acabou && <span className="selo">Esgotado</span>}
                      {!acabou && p.preco_promo_centavos !== null && <span className="selo promo">Promoção</span>}
                      {naSacola > 0 && <span className="selo na-sacola">{naSacola} no {nomeSacola}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {qtdTotal > 0 && (
        <BarraFlutuante
          rotulo={qtdTotal === 1 ? '1 item' : `${qtdTotal} itens`}
          valor={brl(sub)}
          acao={comida ? 'Ver pedido' : 'Ver sacola'}
          aoClicar={() => ir('sacola')}
        />
      )}
    </div>
  );
}
