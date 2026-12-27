// O cliente que abriu pelo QR code da mesa: a faixa com o número, a confirmação do pedido e a conta que se atualiza sozinha.
// O pedido vai direto para a tela do dono, sem WhatsApp nem cadastro.
import { useEffect, useState } from 'react';
import { pedirNaMesa, type Negocio } from '../lib/api.ts';
import { brl, hora, numeroPedido } from '../lib/formatar.ts';
import { situacaoDaConta, type FormaPagamento } from '../lib/mesa.ts';
import type { StatusPedido } from '../lib/mensagens.ts';
import { itensParaPedir, subtotal, type LinhaSacola, type Produto } from '../lib/sacola.ts';
import { mensagemDeErro } from '../lib/supabase.ts';
import type { EstadoMesa } from '../lib/useMesa.ts';
import { PAGAMENTO } from '../lib/whatsapp.ts';
import { CaixaPix } from '../componentes/CaixaPix.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { LinhasSacola } from '../componentes/LinhasSacola.tsx';
import { Voltar } from './TelaProduto.tsx';

const semCifrao = (c: number) => brl(c).replace('R$ ', '');

/** Onde entregar: o número da conta vale mais que o do QR code, porque o dono pode ter mudado o cliente de mesa. */
const numeroDaMesa = (m: EstadoMesa) => (m.conta?.status === 'aberta' ? m.conta.mesa : null) ?? (m.aberta?.mesa || null);

export function FaixaDaMesa({ mesa, aoVerConta }: { mesa: EstadoMesa; aoVerConta: () => void }) {
  if (mesa.situacao === 'nenhuma') return null;
  if (mesa.situacao === 'carregando') return <p className="faixa-mesa" role="status">Abrindo a sua mesa…</p>;
  if (mesa.situacao === 'invalida') {
    return <p className="faixa-mesa aviso" role="alert">Este QR code não está recebendo pedidos agora. Veja o cardápio à vontade e peça para um atendente.</p>;
  }
  if (mesa.situacao === 'erro') {
    return (
      <p className="faixa-mesa aviso" role="alert">Não foi possível abrir a sua mesa. Confira a internet.
        <button type="button" onClick={mesa.tentarDeNovo}>Tentar de novo</button>
      </p>
    );
  }
  const n = numeroDaMesa(mesa);
  return (
    <div className="mesa-topo">
      <div className="faixa-mesa">
        {n && <span className="mesa-numero" aria-hidden="true">{n}</span>}
        <span className="mesa-texto"><strong>{n ? `Você está na mesa ${n}` : 'Peça por aqui'}</strong>{n ? 'O pedido chega aqui' : 'A gente chama pelo seu nome'}</span>
        {mesa.token && <button type="button" onClick={aoVerConta}>Ver conta</button>}
      </div>
      <button type="button" className="link-discreto" onClick={mesa.sair}>{n ? 'Não estou na mesa, quero pedir de casa' : 'Não estou na loja, quero pedir de casa'}</button>
    </div>
  );
}

export function ConfirmarNaMesa({ negocio, mesa, produtos, sacola, aoMudar, aoVoltar, aoPedir }: {
  negocio: Negocio; mesa: EstadoMesa; produtos: Produto[]; sacola: LinhaSacola[];
  aoMudar: (s: LinhaSacola[]) => void; aoVoltar: () => void; aoPedir: () => void;
}) {
  const n = numeroDaMesa(mesa);
  const naHora = mesa.aberta?.pagamento === 'na_hora';
  const formas = negocio.formas_pagamento.length ? negocio.formas_pagamento : (['pix', 'cartao', 'dinheiro'] as FormaPagamento[]);
  const [nome, setNome] = useState(mesa.conta?.nome ?? '');
  const [recado, setRecado] = useState('');
  const [pagamento, setPagamento] = useState<FormaPagamento | null>(formas.length === 1 ? formas[0] : null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const total = subtotal(sacola, produtos);

  async function pedir() {
    if (!n && nome.trim().length < 2) return setErro('Digite seu nome, para a gente saber de quem é o pedido.');
    if (naHora && !pagamento) return setErro('Escolha como vai pagar.');
    setErro('');
    setEnviando(true);
    try {
      const r = await pedirNaMesa(negocio.slug, {
        mesa: mesa.aberta!.mesa, codigo: mesa.codigo, comanda: mesa.token ?? undefined,
        cliente_nome: nome.trim() || undefined, observacao: recado.trim() || undefined,
        pagamento: naHora ? pagamento! : undefined, itens: itensParaPedir(sacola),
      });
      // Conta nova: a troca do token já busca. A mesma conta: busca aqui, para o pedido aparecer na hora
      if (r.comanda === mesa.token) void mesa.recarregarConta();
      else mesa.setToken(r.comanda);
      aoPedir();
    } catch (e) {
      setErro(mensagemDeErro(e as { message?: string }));
      setEnviando(false);
    }
  }

  return (
    <div className="pagina">
      <div className="topo"><Voltar aoClicar={aoVoltar} /></div>
      <form className="conteudo" onSubmit={(e) => { e.preventDefault(); void pedir(); }}>
        <h1 className="titulo pagina-titulo">Seu pedido</h1>
        {sacola.length === 0 ? (
          <>
            <p className="vazio">Nada por aqui ainda. Volte e escolha o que vai pedir.</p>
            <button type="button" className="botao secundario" onClick={aoVoltar}>Ver o cardápio</button>
          </>
        ) : (
          <>
            <div className="faixa-mesa">
              {n && <span className="mesa-numero" aria-hidden="true">{n}</span>}
              <span className="mesa-texto"><strong>{n ? `Entregar na mesa ${n}` : 'Pedido na loja'}</strong>{naHora ? 'Você paga agora, ao pedir' : 'Você paga no caixa, ao sair'}</span>
            </div>
            <LinhasSacola sacola={sacola} produtos={produtos} aoMudar={aoMudar} />
            <label className="campo">{n ? 'Seu nome (opcional)' : 'Seu nome'}
              <input value={nome} onChange={(e) => { setErro(''); setNome(e.target.value); }} autoComplete="given-name" maxLength={60} />
            </label>
            <label className="campo">Algum recado? (opcional)
              <input value={recado} onChange={(e) => setRecado(e.target.value)} maxLength={200} placeholder="Ex.: trazer mais guardanapo" />
            </label>
            {naHora && (
              <fieldset className="grupo">
                <legend><span>Como vai pagar?</span></legend>
                <div className="escolhas">
                  {formas.map((f) => <Escolha key={f} selecionado={pagamento === f} aoEscolher={() => { setErro(''); setPagamento(f); }}>{PAGAMENTO[f]}</Escolha>)}
                </div>
                <p className="aviso-suave">{pagamento === 'pix' ? 'O código do Pix aparece depois que o pedido for confirmado.' : 'Cartão e dinheiro são recebidos no caixa ou pelo atendente.'}</p>
              </fieldset>
            )}
            {erro && <p className="erro" role="alert">{erro}</p>}
            <button type="button" className="botao secundario" onClick={aoVoltar}>Escolher mais</button>
            <button type="submit" className="botao" disabled={enviando}>{enviando ? 'Enviando…' : `Fazer pedido, ${brl(total)}`}</button>
            <p className="aviso-suave centro">O pedido vai na hora para {negocio.nome}. Não precisa de WhatsApp nem de cadastro.</p>
          </>
        )}
      </form>
    </div>
  );
}

function rotulo(status: StatusPedido, aceito: boolean): string {
  if (status === 'cancelado') return aceito ? 'Cancelado' : 'Não aceito';
  if (!aceito) return 'Esperando confirmar';
  return { novo: 'Recebido', separando: 'Em preparo', pronto: 'Pronto', saiu: 'A caminho', concluido: 'Entregue' }[status];
}

export function ContaNaMesa({ negocio, mesa, aoPedirMais }: { negocio: Negocio; mesa: EstadoMesa; aoPedirMais: () => void }) {
  const { conta, recarregarConta } = mesa;
  const aberta = !conta || conta.status === 'aberta';

  useEffect(() => {
    if (!aberta) return;
    const buscar = () => { if (document.visibilityState === 'visible') void recarregarConta(); };
    const t = setInterval(buscar, 12000);
    document.addEventListener('visibilitychange', buscar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', buscar); };
  }, [aberta, recarregarConta]);

  if (!conta) return <div className="pagina"><div className="conteudo conta-mesa"><p className="aviso-suave" role="status">Abrindo a sua conta…</p></div></div>;

  const n = conta.mesa;
  const vivos = conta.pedidos.filter((p) => p.status !== 'cancelado');
  const itens = vivos.reduce((s, p) => s + p.itens.reduce((x, i) => x + i.quantidade, 0), 0);
  const naHora = mesa.aberta?.pagamento === 'na_hora';
  const { titulo, texto } = conta.status === 'fechada'
    ? { titulo: 'Conta paga', texto: `Obrigado pela visita! ${negocio.nome} espera você de novo.` }
    : situacaoDaConta(conta.pedidos, negocio.nome);
  // O Pix só aparece depois do aceite: ninguém paga por um pedido que pode ser recusado
  const semPagarNoPix = naHora ? conta.pedidos.filter((p) => p.aceito && p.status !== 'cancelado' && !p.pago && p.pagamento === 'pix') : [];

  return (
    <div className="pagina">
      <div className="conteudo conta-mesa">
        <div role="status" className="conta-situacao">
          <h1 className="titulo pagina-titulo">{titulo}</h1>
          <p>{texto}{naHora && conta.pedidos.some((p) => !p.aceito && p.status === 'novo' && p.pagamento === 'pix') && ' O código do Pix aparece aqui assim que ele for confirmado.'}</p>
        </div>
        {aberta && semPagarNoPix.map((p) => (
          <CaixaPix key={p.id} negocio={negocio} valor={p.total_centavos} identificador={`PED${numeroPedido(p.numero)}`}
            rodape="Depois mostre o comprovante ao atendente." />
        ))}
        {conta.pedidos.map((p) => (
          <section key={p.id} className={`conta-pedido ${p.status}`}>
            <div className="conta-pedido-topo">
              <strong>Pedido das {hora(new Date(p.criado_em), negocio.fuso)}</strong>
              <span className="conta-chip">{rotulo(p.status, p.aceito)}</span>
            </div>
            {p.itens.map((i, k) => (
              <div key={k} className="conta-item">
                <span>{i.quantidade}× {i.nome}
                  {(i.variacao || i.opcoes.length > 0) && <small>{[i.variacao, ...i.opcoes.map((o) => o.toLowerCase())].filter(Boolean).join(', ')}</small>}
                  {i.observacao && <small>Obs.: {i.observacao}</small>}
                </span>
                <span>{semCifrao(i.total_centavos)}</span>
              </div>
            ))}
            {naHora && p.status !== 'cancelado' && <small className="conta-pago">{p.pago ? 'Pago' : `Falta pagar${p.pagamento ? ` (${PAGAMENTO[p.pagamento].toLowerCase()})` : ''}`}</small>}
          </section>
        ))}
        {vivos.length > 0 && (
          <div className="talao">
            <div className="linha cabecalho"><span>Conta {n ? `da mesa ${n}` : `de ${conta.nome}`}</span><span>{itens} {itens === 1 ? 'item' : 'itens'}</span></div>
            <div className="linha total"><span>Total</span><span>{brl(conta.total_centavos)}</span></div>
          </div>
        )}
        <button type="button" className="botao" onClick={aoPedirMais}>{vivos.length && aberta ? 'Pedir mais alguma coisa' : 'Ver o cardápio'}</button>
        {aberta && conta.a_pagar_centavos > 0 && !naHora && (
          <p className="aviso-suave centro">Quando terminar, pague no caixa. É só dizer: {n ? `mesa ${n}` : `conta de ${conta.nome}`}.</p>
        )}
      </div>
    </div>
  );
}
