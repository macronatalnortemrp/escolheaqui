// Fidelidade: o dono monta o programa (meta, o que conta, prêmio) e acompanha os clientes com cartão.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl, telefoneBonito } from '../../lib/formatar.ts';
import { linkWhatsApp } from '../../lib/whatsapp.ts';
import { centavosParaCampo, paraCentavos } from '../../lib/painel.ts';
import {
  CAMPOS_PROGRAMA, frasePrograma, linkDoCartao, telNormal, textoDoCartao, textoFalta, tituloPremio, unidadeDo,
  type ClienteFiel, type Premio, type Programa, type TipoPremio, type Unidade,
} from '../../lib/fidelidade.ts';
import { Progresso } from '../../componentes/Fidelidade.tsx';
import { Quantidade } from '../../componentes/Quantidade.tsx';
import { erroFidelidade } from './useFidelidade.ts';
import { ehDePedidos, type NegocioPainel, type PropsTela } from './tipos.ts';

interface Item { id: string; nome: string; preco_centavos: number; preco_promo_centavos: number | null }
const META_MAX = 30;
const VALIDADES = [30, 60, 90, 180, 365];
const TIPOS: [TipoPremio, string][] = [['gratis', 'Grátis'], ['percentual', 'Desconto %'], ['valor', 'Desconto R$']];
const precoDe = (i: Item) => i.preco_promo_centavos ?? i.preco_centavos;

function FormPrograma({ negocio, itens, programa, unidade, aoSalvar }: {
  negocio: NegocioPainel; itens: Item[]; programa: Programa | null; unidade: Unidade; aoSalvar: (p: Programa) => void;
}) {
  const pedidos = ehDePedidos(negocio);
  const [ativo, setAtivo] = useState(programa?.ativo ?? true);
  const [meta, setMeta] = useState(programa?.meta ?? 10);
  const [contam, setContam] = useState<string[]>(() => {
    const validos = (programa?.servicos ?? []).filter((id) => itens.some((i) => i.id === id));
    return validos.length ? validos : itens.map((i) => i.id);
  });
  const [minimo, setMinimo] = useState(programa?.minimo_centavos ? centavosParaCampo(programa.minimo_centavos) : '');
  const [tipo, setTipo] = useState<TipoPremio>(programa?.premio_tipo ?? (pedidos ? 'percentual' : 'gratis'));
  const [item, setItem] = useState(itens.some((i) => i.id === programa?.premio_item_id) ? programa!.premio_item_id! : itens[0]?.id ?? '');
  const [percentual, setPercentual] = useState(String(programa?.premio_percentual ?? 10));
  const [maximo, setMaximo] = useState(programa?.premio_max_centavos ? centavosParaCampo(programa.premio_max_centavos) : '');
  const [valor, setValor] = useState(programa?.premio_tipo === 'valor' && programa.premio_centavos ? centavosParaCampo(programa.premio_centavos) : '');
  const [validade, setValidade] = useState(programa?.validade_dias ?? 60);
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const mexeu = () => { setSalvo(false); setErro(''); };

  const escolhido = itens.find((i) => i.id === item);
  const pct = Number(percentual);
  const exemplo: Programa = {
    ativo, meta, servicos: [], minimo_centavos: 0, premio_tipo: tipo, premio_item_id: item || null, premio_nome: escolhido?.nome ?? null,
    premio_centavos: tipo === 'valor' ? paraCentavos(valor) : null, premio_percentual: pct || null, premio_max_centavos: null, validade_dias: validade,
  };
  const temPremio = tipo === 'gratis' ? Boolean(escolhido) : tipo === 'percentual' ? pct > 0 : Boolean(exemplo.premio_centavos);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    mexeu();
    if (!pedidos && !contam.length) return setErro('Marque pelo menos um serviço que conta.');
    const min = minimo.trim() ? paraCentavos(minimo) : 0;
    if (min === null) return setErro('Valor mínimo inválido. Exemplo: 30 ou 29,90.');
    if (tipo === 'gratis' && !escolhido) return setErro(`Escolha qual ${pedidos ? 'produto' : 'serviço'} sai grátis.`);
    if (tipo === 'gratis' && precoDe(escolhido!) <= 0) return setErro('O item grátis precisa ter preço no cadastro.');
    if (tipo === 'percentual' && !(Number.isInteger(pct) && pct >= 1 && pct <= 100)) return setErro('O desconto vai de 1 a 100%, sem vírgula.');
    const max = maximo.trim() ? paraCentavos(maximo) : null;
    if (tipo === 'percentual' && maximo.trim() && !max) return setErro('Limite do desconto inválido. Exemplo: 50 ou 49,90.');
    const centavos = tipo === 'valor' ? paraCentavos(valor) : null;
    if (tipo === 'valor' && !centavos) return setErro('Valor do desconto inválido. Exemplo: 20 ou 19,90.');
    setSalvando(true);
    const { data, error } = await supabase.from('fidelidades').upsert({
      negocio_id: negocio.id, ativo, meta,
      servicos: pedidos || contam.length === itens.length ? [] : contam, // todos marcados = vazio: serviço novo já conta
      minimo_centavos: pedidos ? min : 0,
      premio_tipo: tipo,
      premio_item_id: tipo === 'gratis' ? item : null,
      premio_nome: null,
      premio_centavos: centavos,
      premio_percentual: tipo === 'percentual' ? pct : null,
      premio_max_centavos: tipo === 'percentual' ? max : null,
      validade_dias: validade,
    }).select(CAMPOS_PROGRAMA).single();
    setSalvando(false);
    if (error || !data) return setErro('Não foi possível salvar. Tente de novo.');
    aoSalvar(data as unknown as Programa);
    setSalvo(true);
  }

  return (
    <form className="pp-form-item" onSubmit={salvar} onChange={mexeu}>
      <section className="pp-cartao">
        <label className="pp-interruptor">
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          <span>{ativo ? 'Programa ligado: o cartão aparece na sua página' : 'Programa desligado'}</span>
        </label>
        {!ativo && <p className="aviso-suave">Ninguém perde nada: os carimbos ficam guardados e os prêmios já ganhos continuam valendo.</p>}
      </section>

      <section className="pp-cartao">
        <div className="pp-linha-rotulo"><span>{unidade.feminino ? 'Quantas' : 'Quantos'} {unidade.varios} para ganhar</span><Quantidade valor={meta} min={2} max={META_MAX} aoMudar={(n) => { mexeu(); setMeta(n); }} /></div>
        {programa && meta < programa.meta && <p className="aviso-suave">Quem já tem {meta} carimbos ou mais ganha o prêmio assim que você salvar.</p>}
        {pedidos ? (
          <>
            <label className="campo">Valor mínimo para contar (opcional)
              <span className="pp-prefixo"><span>R$</span><input value={minimo} onChange={(e) => setMinimo(e.target.value)} inputMode="decimal" placeholder="0,00" /></span>
            </label>
            <p className="aviso-suave">Sem a taxa de entrega. Conta quando você marca como entregue ou retirado.</p>
          </>
        ) : (
          <fieldset className="pp-faz">
            <legend>Quais serviços contam</legend>
            <div className="pp-faz-lista">
              {itens.map((i) => (
                <label key={i.id} className="pp-faz-item">
                  <input type="checkbox" checked={contam.includes(i.id)}
                    onChange={() => setContam((l) => (l.includes(i.id) ? l.filter((x) => x !== i.id) : [...l, i.id]))} />{i.nome}
                </label>
              ))}
            </div>
            <small>Conta quando você marca como atendido. Vários serviços no mesmo horário contam uma vez.</small>
          </fieldset>
        )}
      </section>

      <section className="pp-cartao">
        <h2 className="pp-subtitulo">Prêmio</h2>
        <div className="pp-segmentado" role="group" aria-label="Tipo de prêmio">
          {TIPOS.map(([id, nome]) => <button key={id} type="button" aria-pressed={tipo === id} onClick={() => { mexeu(); setTipo(id); }}>{nome}</button>)}
        </div>
        {tipo === 'gratis' && (itens.length ? (
          <>
            <label className="campo">{pedidos ? 'Produto' : 'Serviço'} grátis
              <select value={item} onChange={(e) => setItem(e.target.value)}>
                {itens.map((i) => <option key={i.id} value={i.id}>{i.nome} · {brl(precoDe(i))}</option>)}
              </select>
            </label>
            {escolhido && <p className="aviso-suave">Funciona como um crédito de até {brl(precoDe(escolhido))}: se o cliente escolher algo mais caro, paga a diferença.</p>}
          </>
        ) : <p className="pp-alerta">Cadastre {pedidos ? 'um produto' : 'um serviço'} antes, ou escolha um desconto.</p>)}
        {tipo === 'percentual' && (
          <div className="duas">
            <label className="campo">Desconto (%)<input value={percentual} onChange={(e) => setPercentual(e.target.value)} inputMode="numeric" maxLength={3} /></label>
            <label className="campo">Até quanto (opcional)
              <span className="pp-prefixo"><span>R$</span><input value={maximo} onChange={(e) => setMaximo(e.target.value)} inputMode="decimal" placeholder="Sem limite" /></span>
            </label>
          </div>
        )}
        {tipo === 'valor' && (
          <label className="campo">Desconto
            <span className="pp-prefixo"><span>R$</span><input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="0,00" /></span>
          </label>
        )}
        <label className="campo">O cliente tem quanto tempo para usar
          <select value={validade} onChange={(e) => setValidade(Number(e.target.value))}>
            {[...new Set([...VALIDADES, validade])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d === 365 ? '1 ano' : `${d} dias`}</option>)}
          </select>
        </label>
      </section>

      {temPremio && <p className="pp-nota-ok">O cliente lê: “{frasePrograma(exemplo, unidade)}”</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {salvo && <p className="pp-ok" role="status">{ativo ? 'Programa salvo. Já está valendo na sua página.' : 'Programa desligado.'}</p>}
      <button type="submit" className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar programa'}</button>
    </form>
  );
}

function ItemCliente({ c, programa, unidade, negocio, aoMudar }: {
  c: ClienteFiel; programa: Programa; unidade: Unidade; negocio: NegocioPainel; aoMudar: () => void;
}) {
  const [ajuste, setAjuste] = useState<number | null>(null);
  const [usando, setUsando] = useState<Premio | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const link = linkDoCartao(window.location.origin, negocio.slug, c.token);
  const recado = `Olá, ${c.nome.split(' ')[0] || 'tudo bem'}! ${textoDoCartao(c, programa, unidade, link)}`;

  async function chamar(fn: string, dados: Record<string, unknown>) {
    setErro(''); setOcupado(true);
    const { error } = await supabase.rpc(fn, dados);
    setOcupado(false);
    if (error) return setErro(erroFidelidade(error.message));
    setAjuste(null); setUsando(null);
    aoMudar();
  }

  return (
    <li className="pp-item pp-cliente-fiel">
      <div className="pp-item-topo">
        <span className="pp-item-nome">{c.nome || 'Sem nome'}<small>{telefoneBonito(c.tel)} · {textoFalta(c.feitos, programa.meta, unidade).toLowerCase()}</small></span>
        {c.premios.length > 0 ? <span className="pp-chip">{c.premios.length === 1 ? 'Prêmio pronto' : `${c.premios.length} prêmios`}</span>
          : <strong>{Math.min(c.feitos, programa.meta)} de {programa.meta}</strong>}
      </div>
      <Progresso feitos={c.feitos} meta={programa.meta} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      {ajuste !== null ? (
        <div className="pp-cliente-ajuste">
          <Quantidade valor={ajuste} min={0} max={programa.meta} aoMudar={setAjuste} />
          <button type="button" className="botao" disabled={ocupado} onClick={() => chamar('ajustar_carimbos', { p_negocio: negocio.id, p_tel: c.tel, p_nome: c.nome, p_total: ajuste })}>Salvar contagem</button>
          <button type="button" className="pp-link-botao" onClick={() => setAjuste(null)}>Cancelar</button>
        </div>
      ) : usando ? (
        <div className="pp-acoes">
          <button type="button" className="botao" disabled={ocupado} onClick={() => chamar('usar_premio', { p_premio: usando.id })}>Sim, dar baixa: {tituloPremio(usando)}</button>
          <button type="button" className="pp-link-botao" onClick={() => setUsando(null)}>Não</button>
          <p className="aviso-suave">Use aqui só quando o prêmio for dado no balcão. Dar baixa não tem volta.</p>
        </div>
      ) : (
        <div className="pp-acoes">
          {c.premios[0] && <button type="button" className="botao" onClick={() => setUsando(c.premios[0])}>Usar agora: {tituloPremio(c.premios[0])}</button>}
          <button type="button" className="pp-acao" onClick={() => setAjuste(Math.min(c.feitos, programa.meta))}>Ajustar contagem</button>
          <a className="pp-acao" href={linkWhatsApp(c.tel, recado)} target="_blank" rel="noopener">Mandar o cartão</a>
        </div>
      )}
    </li>
  );
}

function Clientes({ negocio, programa, unidade }: { negocio: NegocioPainel; programa: Programa; unidade: Unidade }) {
  const [busca, setBusca] = useState('');
  const [clientes, setClientes] = useState<ClienteFiel[] | null>(null);
  const [novo, setNovo] = useState(false);
  const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('clientes_fidelidade', { p_negocio: negocio.id, p_busca: busca.trim() || null, p_tels: null });
    if (error) return setErro('Não foi possível carregar os clientes. Confira a internet.');
    setClientes(data as ClienteFiel[]);
  }, [negocio.id, busca]);
  useEffect(() => { const t = setTimeout(() => void carregar(), 250); return () => clearTimeout(t); }, [carregar]);

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (nome.trim().length < 2) return setErro('Digite o nome do cliente.');
    if (!telNormal(tel)) return setErro('WhatsApp inválido. Use DDD + número, ex.: 84 99999-0000.');
    // Quem já tem cartão não pode ter a contagem trocada sem querer por este formulário
    const { data } = await supabase.rpc('clientes_fidelidade', { p_negocio: negocio.id, p_busca: null, p_tels: [tel] });
    if (Array.isArray(data) && data.length) return setErro('Esse cliente já tem cartão. Procure na lista e use Ajustar contagem.');
    const { error } = await supabase.rpc('ajustar_carimbos', { p_negocio: negocio.id, p_tel: tel, p_nome: nome.trim(), p_total: total });
    if (error) return setErro(erroFidelidade(error.message));
    setNovo(false); setNome(''); setTel(''); setTotal(0); setBusca('');
    void carregar();
  }

  return (
    <>
      {novo ? (
        <form className="pp-cartao" onSubmit={adicionar}>
          <h2 className="pp-subtitulo">Adicionar cliente</h2>
          <p className="aviso-suave">Para quem já tinha cartão de papel: comece de onde ele parou.</p>
          <div className="duas">
            <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} /></label>
            <label className="campo">WhatsApp<input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="(84) 99999-0000" /></label>
          </div>
          <div className="pp-linha-rotulo"><span>Carimbos que já tem</span><Quantidade valor={total} min={0} max={programa.meta} aoMudar={setTotal} /></div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="pp-acoes">
            <button type="submit" className="botao">Adicionar</button>
            <button type="button" className="pp-link-botao" onClick={() => { setNovo(false); setErro(''); }}>Cancelar</button>
          </div>
        </form>
      ) : <button type="button" className="botao secundario" onClick={() => setNovo(true)}>Adicionar cliente</button>}
      <label className="campo">Buscar<input value={busca} onChange={(e) => setBusca(e.target.value)} type="search" placeholder="Nome ou WhatsApp" /></label>
      {!novo && erro && <p className="erro" role="alert">{erro}</p>}
      {clientes === null && !erro && <p className="aviso-suave">Carregando clientes…</p>}
      {clientes?.length === 0 && <p className="vazio">{busca.trim() ? 'Ninguém com esse nome ou número.' : `O cartão de cada cliente aparece aqui sozinho depois ${unidade.feminino ? 'da primeira' : 'do primeiro'} ${unidade.um}.`}</p>}
      <ul className="pp-lista">
        {clientes?.map((c) => <ItemCliente key={c.id} c={c} programa={programa} unidade={unidade} negocio={negocio} aoMudar={carregar} />)}
      </ul>
    </>
  );
}

export function AbaFidelidade({ negocio }: PropsTela) {
  const [programa, setPrograma] = useState<Programa | null>(null);
  const [itens, setItens] = useState<Item[] | null>(null);
  const [aba, setAba] = useState<'programa' | 'clientes'>('programa');
  const [erro, setErro] = useState('');
  const unidade = unidadeDo(negocio);

  useEffect(() => {
    void Promise.all([
      supabase.from('fidelidades').select(CAMPOS_PROGRAMA).eq('negocio_id', negocio.id).maybeSingle(),
      supabase.from('itens').select('id, nome, preco_centavos, preco_promo_centavos').eq('negocio_id', negocio.id)
        .eq('tipo', ehDePedidos(negocio) ? 'produto' : 'servico').eq('ativo', true).order('ordem').order('nome'),
    ]).then(([p, i]) => {
      if (p.error || i.error) return setErro('Não foi possível carregar a fidelidade. Confira a internet.');
      setPrograma((p.data as unknown as Programa | null) ?? null);
      setItens((i.data ?? []) as Item[]);
    });
  }, [negocio]);

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (!itens) return <p className="aviso-suave">Carregando…</p>;
  return (
    <>
      {programa && (
        <div className="pp-segmentado" role="group" aria-label="Fidelidade">
          <button type="button" aria-pressed={aba === 'programa'} onClick={() => setAba('programa')}>Programa</button>
          <button type="button" aria-pressed={aba === 'clientes'} onClick={() => setAba('clientes')}>Clientes</button>
        </div>
      )}
      {aba === 'clientes' && programa
        ? <Clientes negocio={negocio} programa={programa} unidade={unidade} />
        : <FormPrograma negocio={negocio} itens={itens} programa={programa} unidade={unidade} aoSalvar={setPrograma} />}
    </>
  );
}
