// Comandas (lanchonete): as contas abertas de quem está na loja. A equipe abre pelo número ou pelo nome, lança os pedidos,
// corrige, junta e fecha a conta. Os pedidos do QR code da mesa caem nas mesmas comandas.
import { useCallback, useEffect, useRef, useState } from 'react';
import { carregarCatalogo, type Categoria } from '../../lib/api.ts';
import { hojeNoFuso } from '../../lib/datas.ts';
import { brl, hora, numeroPedido } from '../../lib/formatar.ts';
import {
  andamentoDaComanda, comandaNaFrase, contaDaComanda, erroDaComanda, tituloDaComanda, type Comanda, type FormaPagamento, type PedidoDaComanda,
} from '../../lib/mesa.ts';
import type { LinhaSacola, Produto } from '../../lib/sacola.ts';
import { supabase } from '../../lib/supabase.ts';
import { PAGAMENTO } from '../../lib/whatsapp.ts';
import { codigoPix } from '../../componentes/CaixaPix.tsx';
import { CodigoQr } from '../../componentes/CodigoQr.tsx';
import { ItensDoPedido } from './ItensDoPedido.tsx';
import { LancarPedido, type AlvoDoPedido } from './LancarPedido.tsx';
import type { PropsTela } from './tipos.ts';
import { useTelas } from './useTelas.ts';

type Vista = { v: 'lista' } | { v: 'nova' } | { v: 'lancar'; alvo: AlvoDoPedido } | { v: 'comanda'; id: string } | { v: 'fechar'; id: string };

const CAMPOS = 'id, numero, nome, status, aberta_em, fechada_em, '
  + 'pedidos(id, numero, cliente_nome, itens, total_centavos, status, aceito, origem, pago_em, pagamento, observacao, criado_em)';
const FORMAS: FormaPagamento[] = ['pix', 'cartao', 'dinheiro'];

const NOME_STATUS = { novo: 'Novo', separando: 'Em preparo', pronto: 'Pronto', saiu: 'A caminho', concluido: 'Entregue', cancelado: 'Cancelado' } as const;

export function AbaComandas({ negocio, mesa, definirTopo, irPara }: PropsTela) {
  const { tela, ir, voltar, aoInicio } = useTelas<Vista>('comandas', { v: 'lista' });
  const [comandas, setComandas] = useState<Comanda[] | null>(null);
  const [catalogo, setCatalogo] = useState<{ categorias: Categoria[]; produtos: Produto[] } | null>(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  // O que já foi escolhido em cada mesa e ainda não foi lançado: voltar sem querer não perde o pedido
  const rascunhos = useRef(new Map<string, LinhaSacola[]>());

  const carregar = useCallback(async () => {
    const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data, error } = await supabase.from('comandas').select(CAMPOS).eq('negocio_id', negocio.id)
      .or(`status.eq.aberta,and(status.eq.fechada,fechada_em.gte."${desde}")`).order('aberta_em');
    if (error) return setErro('Não foi possível carregar as comandas. Confira a internet.');
    setErro('');
    setComandas((data ?? []) as unknown as Comanda[]);
  }, [negocio.id]);

  useEffect(() => {
    void carregar();
    const buscar = () => { if (document.visibilityState === 'visible') void carregar(); };
    const t = setInterval(buscar, 10000);
    document.addEventListener('visibilitychange', buscar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', buscar); };
  }, [carregar]);
  useEffect(() => {
    if (tela.v !== 'lancar') return;
    carregarCatalogo(negocio.id).then(setCatalogo).catch(() => setErro('Não foi possível abrir o cardápio. Confira a internet e volte a tentar.'));
  }, [tela.v, negocio.id]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t); }, [aviso]);

  const abertas = (comandas ?? []).filter((c) => c.status === 'aberta');
  const atual = tela.v === 'comanda' || tela.v === 'fechar' ? comandas?.find((c) => c.id === tela.id) ?? null : null;
  const titulo = tela.v === 'nova' ? 'Nova comanda' : tela.v === 'lancar' ? tela.alvo.titulo
    : tela.v === 'comanda' ? (atual ? tituloDaComanda(atual) : 'Comanda')
    : tela.v === 'fechar' ? (atual ? `Fechar a ${comandaNaFrase(atual)}` : 'Fechar a conta') : null;
  const voltarRef = useRef(voltar);
  voltarRef.current = voltar;
  const semMenu = tela.v === 'lancar';
  useEffect(() => {
    definirTopo(titulo ? { titulo, aoVoltar: () => voltarRef.current(), semMenu } : null);
    return () => definirTopo(null);
  }, [titulo, semMenu, definirTopo]);

  const topoDaLista = (
    <>
      {aviso && <p className="pp-nota-ok" role="status">{aviso}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
    </>
  );

  if (tela.v === 'lancar') {
    const chave = tela.alvo.comanda_id ?? `${tela.alvo.mesa ?? ''}:${tela.alvo.nome ?? ''}`;
    return (
      <>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <LancarPedido key={chave} negocio={negocio} alvo={tela.alvo} catalogo={catalogo} naHora={mesa?.pagamento === 'na_hora'}
          inicial={rascunhos.current.get(chave) ?? []} aoMudar={(l) => rascunhos.current.set(chave, l)}
          aoLancar={(numero) => {
            rascunhos.current.delete(chave);
            setAviso(`Pedido nº ${numeroPedido(numero)} lançado: ${tela.alvo.titulo}.`);
            void carregar();
            if (tela.alvo.comanda_id) voltar(); else aoInicio();
          }} />
      </>
    );
  }

  if (comandas === null) return <>{topoDaLista}{!erro && <p className="aviso-suave">Carregando comandas…</p>}</>;

  if (tela.v === 'nova') {
    return <NovaComanda identificacao={mesa?.identificacao ?? 'mesa'} quantidade={mesa?.quantidade ?? 10} abertas={abertas}
      aoEscolher={(alvo) => ir({ v: 'lancar', alvo })} />;
  }
  if (tela.v === 'comanda' || tela.v === 'fechar') {
    if (!atual || atual.status !== 'aberta') {
      return (
        <>
          {topoDaLista}
          <p className="vazio">Esta comanda não está mais aberta. Ela foi fechada, cancelada ou juntada com outra.</p>
          <button type="button" className="botao" onClick={aoInicio}>Ver as comandas</button>
        </>
      );
    }
    if (tela.v === 'fechar') {
      return <FecharConta key={atual.id} comanda={atual} negocio={negocio} irPara={irPara} recarregar={carregar}
        aoFechar={(texto) => { setAviso(texto); void carregar(); aoInicio(); }} />;
    }
    return (
      <>
        {topoDaLista}
        <ComandaAberta key={atual.id} comanda={atual} outras={abertas.filter((c) => c.id !== atual.id)} fuso={negocio.fuso}
          semNumeros={mesa?.identificacao === 'nome'} recarregar={carregar}
          aoLancar={() => ir({ v: 'lancar', alvo: { titulo: tituloDaComanda(atual), comanda_id: atual.id } })}
          aoFechar={() => ir({ v: 'fechar', id: atual.id })}
          aoSair={(texto) => { setAviso(texto); void carregar(); aoInicio(); }} />
      </>
    );
  }

  const hoje = hojeNoFuso(negocio.fuso);
  const fechadas = comandas.filter((c) => c.status === 'fechada' && c.fechada_em && hojeNoFuso(negocio.fuso, new Date(c.fechada_em)) === hoje)
    .sort((a, b) => b.fechada_em!.localeCompare(a.fechada_em!));
  const aReceber = abertas.reduce((s, c) => s + contaDaComanda(c.pedidos).aReceber, 0);

  async function reabrir(c: Comanda) {
    const { error } = await supabase.rpc('reabrir_comanda', { p_comanda: c.id });
    if (error) return setErro(erroDaComanda(error));
    setAviso(`${tituloDaComanda(c)} aberta de novo. O valor saiu do faturamento até você fechar.`);
    void carregar();
  }

  return (
    <>
      <div className="pp-titulo-acao">
        <h1 className="titulo pp-titulo">Comandas</h1>
        <button type="button" className="botao" onClick={() => ir({ v: 'nova' })}>Nova comanda</button>
      </div>
      {topoDaLista}
      {abertas.length > 0
        ? <p className="aviso-suave">{abertas.length} {abertas.length === 1 ? 'aberta' : 'abertas'}, <strong>{brl(aReceber)}</strong> a receber</p>
        : <p className="vazio">Nenhuma comanda aberta. Chegou cliente? Toque em Nova comanda e lance o pedido.</p>}
      <ul className="pp-lista">
        {abertas.map((c) => {
          const conta = contaDaComanda(c.pedidos);
          const doQr = conta.faltaAceitar.reduce((s, p) => s + p.total_centavos, 0);
          const linha = [c.numero ? c.nome : mesa?.identificacao === 'nome' ? '' : 'sem mesa', `desde ${hora(new Date(c.aberta_em), negocio.fuso)}`, andamentoDaComanda(c.pedidos)];
          return (
            <li key={c.id}>
              <button type="button" className="pp-item pp-comanda" onClick={() => ir({ v: 'comanda', id: c.id })}>
                <span className="pp-comanda-linha">
                  <span className="pp-item-nome">{tituloDaComanda(c)}<small>{linha.filter(Boolean).join(', ')}</small></span>
                  <strong>{brl(conta.aReceber)}</strong>
                </span>
                {doQr > 0 && <span className="pp-alerta">{conta.faltaAceitar[0].cliente_nome || 'O cliente'} pediu {conta.aceitos.length > 0 && 'mais '}<strong>{brl(doQr)}</strong> pelo QR code. Falta você aceitar.</span>}
                {conta.aReceber === 0 && conta.pago > 0 && <span className="pp-ok">Tudo pago ({brl(conta.pago)})</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {fechadas.length > 0 && (
        <>
          <h2 className="pp-subtitulo">Fechadas hoje</h2>
          <ul className="pp-lista">
            {fechadas.map((c) => {
              const conta = contaDaComanda(c.pedidos);
              const formas = [...new Set(conta.aceitos.map((p) => p.pagamento && PAGAMENTO[p.pagamento]).filter(Boolean))].join(' e ');
              return (
                <li key={c.id} className="pp-item pp-comanda-linha">
                  <span className="pp-item-nome">{tituloDaComanda(c)}<small>{[formas, `às ${hora(new Date(c.fechada_em!), negocio.fuso)}`].filter(Boolean).join(', ')}</small></span>
                  <strong>{brl(conta.total)}</strong>
                  <button type="button" className="pp-link-botao" onClick={() => reabrir(c)}>Reabrir</button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ nova comanda
function NovaComanda({ identificacao, quantidade, abertas, aoEscolher }: {
  identificacao: 'mesa' | 'objeto' | 'nome'; quantidade: number; abertas: Comanda[]; aoEscolher: (a: AlvoDoPedido) => void;
}) {
  const soNome = identificacao === 'nome';
  const [numero, setNumero] = useState<number | null>(null);
  const [nome, setNome] = useState('');
  const doNumero = numero ? abertas.find((c) => c.numero === numero) : undefined;
  const n = nome.trim();
  const pronto = Boolean(numero) || n.length >= 2;
  return (
    <form className="pp-form-item" onSubmit={(e) => {
      e.preventDefault();
      if (!pronto) return;
      aoEscolher(doNumero
        ? { titulo: tituloDaComanda(doNumero), comanda_id: doNumero.id }
        : { titulo: tituloDaComanda({ numero, nome: n }), ...(numero ? { mesa: numero } : {}), ...(n ? { nome: n } : {}) });
    }}>
      {!soNome && (
        <>
          <h2 className="pp-subtitulo">{identificacao === 'objeto' ? 'Qual é o número?' : 'Qual é a mesa?'}</h2>
          <GradeDeNumeros quantidade={quantidade} marcado={numero} abertas={abertas} aoMarcar={(x) => setNumero(x === numero ? null : x)} />
          <p className="aviso-suave">Tocou em uma mesa já aberta? O pedido entra na conta dela.</p>
        </>
      )}
      <label className="campo">{soNome ? 'Nome do cliente' : 'Nome do cliente (opcional)'}
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Carla" maxLength={60} autoComplete="off" autoFocus={soNome} />
      </label>
      {!soNome && <p className="aviso-suave">Sem mesa? Digite só o nome. Serve para balcão e para quem está em pé.</p>}
      <button type="submit" className="botao" disabled={!pronto}>{!pronto ? (soNome ? 'Digite o nome' : 'Escolha a mesa ou digite o nome') : `Escolher os itens ${numero ? `da mesa ${numero}` : `de ${n}`}`}</button>
    </form>
  );
}

function GradeDeNumeros({ quantidade, marcado, abertas, aoMarcar, bloquearAbertas }: {
  quantidade: number; marcado: number | null; abertas: Comanda[]; aoMarcar: (n: number) => void; bloquearAbertas?: boolean;
}) {
  // Um número acima da quantidade (o dono diminuiu depois) continua na lista enquanto a comanda estiver aberta
  const numeros = [...new Set([...Array.from({ length: quantidade }, (_, i) => i + 1), ...abertas.flatMap((c) => c.numero ?? [])])].sort((a, b) => a - b);
  return (
    <div className="pp-numeros-mesa">
      {numeros.map((n) => {
        const ocupada = abertas.some((c) => c.numero === n);
        return (
          <button key={n} type="button" aria-pressed={marcado === n} className={ocupada ? 'ocupada' : undefined} disabled={ocupada && bloquearAbertas} onClick={() => aoMarcar(n)}>
            {n}{ocupada && <small>aberta</small>}
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ comanda aberta
function ComandaAberta({ comanda, outras, fuso, semNumeros, recarregar, aoLancar, aoFechar, aoSair }: {
  comanda: Comanda; outras: Comanda[]; fuso: string; semNumeros: boolean; recarregar: () => Promise<void>;
  aoLancar: () => void; aoFechar: () => void; aoSair: (aviso: string) => void;
}) {
  const conta = contaDaComanda(comanda.pedidos);
  const [painel, setPainel] = useState<'mudar' | 'juntar' | 'cancelar' | null>(null);
  const [tirando, setTirando] = useState<{ pedido: string; linha: number } | null>(null);
  const [numero, setNumero] = useState(comanda.numero ? String(comanda.numero) : '');
  const [nome, setNome] = useState(comanda.nome);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const daqui = comandaNaFrase(comanda);

  async function fazer(acao: () => PromiseLike<{ error: { message: string } | null }>, depois?: () => void) {
    setErro('');
    setOcupado(true);
    const { error } = await acao();
    await recarregar();
    setOcupado(false);
    if (error) return setErro(erroDaComanda(error));
    setPainel(null);
    setTirando(null);
    depois?.();
  }
  const tirar = (p: PedidoDaComanda, linha: number, quantidade: number) =>
    fazer(() => supabase.rpc('tirar_item', { p_pedido: p.id, p_linha: linha, p_nome: p.itens[linha].nome, p_quantidade: quantidade }));
  const responder = (p: PedidoDaComanda, aceitar: boolean) =>
    fazer(() => supabase.from('pedidos').update(aceitar ? { aceito: true, status: 'separando' } : { status: 'cancelado' }).eq('id', p.id));

  return (
    <>
      <div className="pp-conta-topo">
        <span className="aviso-suave">{[comanda.numero ? comanda.nome : '', `desde ${hora(new Date(comanda.aberta_em), fuso)}`].filter(Boolean).join(', ')}</span>
        <strong>{brl(conta.aReceber)}</strong>
        {conta.pago > 0 && <span className="pp-ok">{brl(conta.pago)} já pagos</span>}
      </div>
      <div className="pp-dois-botoes">
        <button type="button" className="botao secundario" onClick={aoLancar}>Lançar mais</button>
        <button type="button" className="botao confirmar" onClick={aoFechar}>Fechar conta</button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}

      <ul className="pp-lista">
        {conta.vivos.map((p) => (
          <li key={p.id} className={`pp-item pp-pedido ${p.aceito ? '' : 'novo'}`}>
            <div className="pp-item-topo">
              <span className="pp-item-nome">Pedido nº {numeroPedido(p.numero)}
                <small>{hora(new Date(p.criado_em), fuso)}, {p.origem === 'qr' ? 'pedido pelo QR code' : 'lançado pela equipe'}{p.pago_em ? ', já pago' : ''}</small>
              </span>
              <span className={`pp-chip ${p.aceito ? p.status : 'novo'}`}>{p.aceito ? NOME_STATUS[p.status] : 'Falta aceitar'}</span>
            </div>
            <ItensDoPedido itens={p.itens} acao={p.pago_em || !p.aceito ? undefined : (linha) => {
              const aberto = tirando?.pedido === p.id && tirando.linha === linha;
              const i = p.itens[linha];
              if (!aberto) return <button type="button" className="pp-link-botao" aria-label={`Tirar ${i.nome}`} onClick={() => { setErro(''); setTirando({ pedido: p.id, linha }); }}>Tirar</button>;
              return (
                <span className="pp-tirar">
                  {i.quantidade > 1 && <button type="button" className="pp-acao pp-perigo" disabled={ocupado} onClick={() => tirar(p, linha, 1)}>Tirar 1</button>}
                  <button type="button" className="pp-acao pp-perigo" disabled={ocupado} onClick={() => tirar(p, linha, i.quantidade)}>{i.quantidade > 1 ? `Tirar os ${i.quantidade}` : 'Sim, tirar'}</button>
                  <button type="button" className="pp-link-botao" onClick={() => setTirando(null)}>Não</button>
                </span>
              );
            }} />
            {p.observacao && <p className="aviso-suave">Recado: {p.observacao}</p>}
            {!p.aceito && (
              <div className="pp-acoes">
                <button type="button" className="botao confirmar" disabled={ocupado} onClick={() => responder(p, true)}>Aceitar pedido</button>
                <button type="button" className="botao secundario" disabled={ocupado} onClick={() => responder(p, false)}>Recusar</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <section className="pp-lista-acoes">
        <button type="button" aria-expanded={painel === 'mudar'} onClick={() => setPainel(painel === 'mudar' ? null : 'mudar')}>{semNumeros ? 'Mudar o nome' : 'Mudar de mesa ou de nome'}</button>
        {painel === 'mudar' && (
          <form className="pp-acao-aberta" onSubmit={(e) => { e.preventDefault(); void fazer(() => supabase.rpc('mudar_comanda', { p_comanda: comanda.id, p_mesa: Number(numero) || null, p_nome: nome })); }}>
            <div className={semNumeros ? undefined : 'duas'}>
              {!semNumeros && <label className="campo">Número (vazio = sem mesa)<input value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" /></label>}
              <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} /></label>
            </div>
            <button type="submit" className="botao" disabled={ocupado}>Salvar</button>
          </form>
        )}
        {outras.length > 0 && <button type="button" aria-expanded={painel === 'juntar'} onClick={() => setPainel(painel === 'juntar' ? null : 'juntar')}>Juntar com outra comanda</button>}
        {painel === 'juntar' && (
          <div className="pp-acao-aberta">
            <p className="aviso-suave">Os pedidos da {daqui} passam para a comanda que você tocar, e a {daqui} {comanda.numero ? 'fica livre' : 'some da lista'}.</p>
            <div className="pp-chips">
              {outras.map((o) => (
                <button key={o.id} type="button" className="pp-chip-botao" disabled={ocupado}
                  onClick={() => fazer(() => supabase.rpc('juntar_comandas', { p_de: comanda.id, p_para: o.id }), () => aoSair(`Conta da ${daqui} juntada com ${tituloDaComanda(o)}.`))}>
                  {tituloDaComanda(o)}, {brl(contaDaComanda(o.pedidos).aReceber)}
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" className="pp-cor-perigo" aria-expanded={painel === 'cancelar'} onClick={() => setPainel(painel === 'cancelar' ? null : 'cancelar')}>Cancelar comanda</button>
        {painel === 'cancelar' && (
          <div className="pp-acao-aberta">
            <p className="aviso-suave">Use se o cliente desistiu. Todos os pedidos são cancelados, nada entra no faturamento e não tem volta.</p>
            <div className="pp-acoes">
              <button type="button" className="botao perigo" disabled={ocupado}
                onClick={() => fazer(() => supabase.rpc('cancelar_comanda', { p_comanda: comanda.id }), () => aoSair(`${tituloDaComanda(comanda)} cancelada.`))}>Sim, cancelar a comanda</button>
              <button type="button" className="pp-link-botao" onClick={() => setPainel(null)}>Não</button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

// ------------------------------------------------------------------ fechar a conta
function FecharConta({ comanda, negocio, irPara, recarregar, aoFechar }: {
  comanda: Comanda; negocio: PropsTela['negocio']; irPara: PropsTela['irPara']; recarregar: () => Promise<void>; aoFechar: (aviso: string) => void;
}) {
  const conta = contaDaComanda(comanda.pedidos);
  const [forma, setForma] = useState<FormaPagamento | null>(null);
  const [erro, setErro] = useState('');
  const [fechando, setFechando] = useState(false);
  const total = conta.aReceber;
  const pix = codigoPix(negocio, total, `MESA${comanda.numero ?? ''}`);
  const espera = conta.faltaAceitar.length;
  const naoEntregues = conta.aceitos.filter((p) => p.status !== 'concluido').length;

  async function fechar() {
    if (total > 0 && !forma) return setErro('Escolha como o cliente pagou.');
    setErro('');
    setFechando(true);
    const { error } = await supabase.rpc('fechar_comanda', { p_comanda: comanda.id, p_pagamento: forma, p_total: total });
    setFechando(false);
    if (error) { await recarregar(); return setErro(erroDaComanda(error)); }
    aoFechar(`${tituloDaComanda(comanda)} fechada. ${brl(conta.total)} no faturamento.`);
  }

  return (
    <>
      <section className="pp-cartao">
        <ItensDoPedido itens={conta.aceitos.filter((p) => !p.pago_em).flatMap((p) => p.itens)} liso />
        {conta.pago > 0 && <div className="pp-comanda-linha aviso-suave"><span>Já pago antes</span><span>{brl(conta.pago)}</span></div>}
        <div className="pp-total"><strong>{conta.pago > 0 ? 'Falta receber' : 'Total'}</strong><strong>{brl(total)}</strong></div>
      </section>
      {espera > 0 && <p className="pp-alerta">{espera === 1 ? 'Há 1 pedido' : `Há ${espera} pedidos`} do QR code esperando. Volte e aceite ou recuse antes de fechar.</p>}
      {naoEntregues > 0 && <p className="aviso-suave">{naoEntregues === 1 ? '1 pedido ainda não foi marcado como entregue' : `${naoEntregues} pedidos ainda não foram marcados como entregues`}. Fechar a conta marca tudo como entregue.</p>}
      {total > 0 && (
        <>
          <h2 className="pp-subtitulo">Como o cliente pagou?</h2>
          <div className="pp-formas" role="group" aria-label="Forma de pagamento">
            {FORMAS.map((f) => <button key={f} type="button" aria-pressed={forma === f} onClick={() => { setErro(''); setForma(f); }}>{PAGAMENTO[f]}</button>)}
          </div>
          {forma === 'pix' && (pix ? (
            <section className="pp-cartao pp-pix-qr">
              <CodigoQr texto={pix} rotulo={`QR code do Pix de ${brl(total)}`} />
              <span>Mostre para o cliente pagar com o app do banco. O valor já vai preenchido.</span>
            </section>
          ) : (
            <p className="aviso-suave">Para mostrar aqui o QR code do Pix com o valor, preencha chave, nome e cidade. <button type="button" className="pp-link-forte" onClick={() => irPara('entrega')}>Abrir Entrega e pagamento</button></p>
          ))}
        </>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="button" className="botao confirmar" disabled={fechando || espera > 0} onClick={fechar}>
        {fechando ? 'Fechando…' : total > 0 ? `Recebi ${brl(total)} e fechar` : 'Fechar a conta'}
      </button>
      <p className="aviso-suave">{forma === 'pix' && 'Confira o Pix no seu banco antes de fechar. '}A venda entra no faturamento{comanda.numero ? ` e a mesa ${comanda.numero} fica livre` : ''}.</p>
    </>
  );
}
