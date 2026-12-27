// Faturamento da loja e da lanchonete: quanto vendeu no período, o que mais saiu e como o cliente paga.
// Todo pedido não cancelado conta como venda, mesmo que o dono esqueça de marcar "Entregue"; o da mesa, só depois de pago.
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { brl } from '../../lib/formatar.ts';
import { hojeNoFuso } from '../../lib/datas.ts';
import { PAGAMENTO } from '../../lib/whatsapp.ts';
import {
  NOMES_PERIODO, NOME_DIA_ISO, calcularPeriodo, rotuloDoPonto, somarDias, variacao, type Periodo, type TipoPeriodo,
} from '../../lib/periodos.ts';
import { GraficoFaturamento } from '../../componentes/GraficoFaturamento.tsx';
import { ANTERIOR, Barras } from './AbaFaturamento.tsx';
import type { PropsTela } from './tipos.ts';

interface Resumo {
  faturado: number; faturado_anterior: number; pedidos: number; pedidos_anterior: number;
  produtos_centavos: number; taxas_centavos: number; itens: number;
  em_andamento: number; em_andamento_centavos: number; cancelados: number; cancelados_centavos: number;
  /** A partir da 0015; ausentes no banco antigo. */
  mesas?: number; comandas_abertas?: number; comandas_abertas_centavos?: number;
  entregas: number; retiradas: number; clientes: number; clientes_voltaram: number;
}
interface Dados {
  resumo: Resumo;
  serie: { i: number; inicio: string; atual: number; anterior: number; atendimentos: number }[];
  produtos: { nome: string; quantidade: number; valor: number }[];
  pagamentos: { forma: keyof typeof PAGAMENTO; pedidos: number; valor: number }[];
  bairros: { nome: string; pedidos: number; valor: number }[];
  dias_semana: { dia: number; atendimentos: number; valor: number }[];
  horas: { hora: number; atendimentos: number }[];
}

const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function AbaFaturamentoPedidos({ negocio, mesa }: PropsTela) {
  const comida = negocio.tema === 'comida';
  const hoje = hojeNoFuso(negocio.fuso);
  const [tipo, setTipo] = useState<TipoPeriodo>('mes');
  const [escolhido, setEscolhido] = useState({ inicio: somarDias(hoje, -29), fim: hoje });
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const periodo: Periodo = calcularPeriodo(tipo, negocio.fuso, escolhido);

  useEffect(() => {
    let vale = true;
    setDados(null); setErro('');
    void supabase.rpc('faturamento_pedidos', { p_negocio: negocio.id, p_inicio: periodo.inicio, p_fim: periodo.fim, p_agrupar: periodo.agrupar })
      .then(({ data, error }) => {
        if (!vale) return;
        if (error || !data) setErro('Não foi possível carregar o faturamento. Tente de novo.');
        else setDados(data as Dados);
      });
    return () => { vale = false; };
  }, [negocio.id, periodo.inicio, periodo.fim, periodo.agrupar]);

  const r = dados?.resumo;
  const v = r ? variacao(r.faturado, r.faturado_anterior) : null;
  const ticket = r && r.pedidos ? r.faturado / r.pedidos : 0;
  let pontos = (dados?.serie ?? []).map((p) => ({
    rotulo: rotuloDoPonto(periodo.agrupar, p.inicio, periodo.agrupar === 'hora' ? p.i : 0),
    atual: p.atual, anterior: p.anterior, atendimentos: p.atendimentos,
  }));
  if (periodo.agrupar === 'hora') {
    // Mostra só a faixa do dia com movimento (ou o horário comercial)
    const comDado = (dados?.serie ?? []).filter((p) => p.atual || p.anterior).map((p) => p.i);
    const ini = Math.min(8, ...comDado), fim = Math.max(22, ...comDado);
    pontos = pontos.slice(ini, fim + 1);
  }
  const vazio = r && r.pedidos === 0 && r.cancelados === 0;

  return (
    <>
      <h1 className="titulo pp-titulo">Faturamento</h1>
      <div className="pp-segmentado" role="group" aria-label="Período">
        {(Object.keys(NOMES_PERIODO) as TipoPeriodo[]).map((t) => (
          <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)}>{NOMES_PERIODO[t]}</button>
        ))}
      </div>
      {tipo === 'periodo' && (
        <div className="duas">
          <label className="campo">De<input type="date" value={escolhido.inicio} max={escolhido.fim} onChange={(e) => e.target.value && setEscolhido((x) => ({ ...x, inicio: e.target.value }))} /></label>
          <label className="campo">Até<input type="date" value={escolhido.fim} min={escolhido.inicio} onChange={(e) => e.target.value && setEscolhido((x) => ({ ...x, fim: e.target.value }))} /></label>
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!dados && !erro && <p className="aviso-suave">Somando…</p>}

      {r && (
        <>
          <div className="pp-numeros">
            <div className="pp-numero principal">
              <span>Vendido</span>
              <strong>{brl(r.faturado)}</strong>
              <small className={v === null ? '' : v >= 0 ? 'sobe' : 'desce'}>
                {v === null ? `Sem base para comparar com ${ANTERIOR[tipo]}` : `${v >= 0 ? '+' : ''}${v}% que ${ANTERIOR[tipo]}`}
              </small>
            </div>
            <div className="pp-numero">
              <span>Pedidos</span>
              <strong>{r.pedidos}</strong>
              <small>{r.pedidos ? `ticket médio ${brl(ticket)}` : 'nenhum ainda'}</small>
            </div>
            <div className="pp-numero">
              <span>{comida ? 'Itens pedidos' : 'Peças vendidas'}</span>
              <strong>{r.itens}</strong>
              <small>{r.pedidos ? `${(r.itens / r.pedidos).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por pedido` : 'nenhum ainda'}</small>
            </div>
            <div className="pp-numero">
              <span>Em andamento</span>
              <strong>{brl(r.em_andamento_centavos)}</strong>
              <small>{r.em_andamento ? `${qtd(r.em_andamento, 'pedido', 'pedidos')} sem marcar entregue` : 'tudo entregue'}</small>
            </div>
            <div className="pp-numero">
              <span>Entregas</span>
              <strong>{r.entregas}</strong>
              <small>{qtd(r.retiradas, 'retirada', 'retiradas')}{r.taxas_centavos ? ` · ${brl(r.taxas_centavos)} em taxas` : ''}</small>
            </div>
            {Boolean(mesa || r.mesas) && (
              <>
                <div className="pp-numero">
                  <span>Pedidos na mesa</span>
                  <strong>{r.mesas ?? 0}</strong>
                  <small>já pagos, no período</small>
                </div>
                <div className="pp-numero">
                  <span>Contas abertas agora</span>
                  <strong>{brl(r.comandas_abertas_centavos ?? 0)}</strong>
                  <small>{r.comandas_abertas ? `${qtd(r.comandas_abertas, 'comanda', 'comandas')} a receber` : 'nenhuma comanda aberta'}</small>
                </div>
              </>
            )}
            <div className="pp-numero">
              <span>Clientes que voltaram</span>
              <strong>{r.clientes_voltaram}</strong>
              <small>de {qtd(r.clientes, 'cliente', 'clientes')}</small>
            </div>
            <div className="pp-numero">
              <span>Cancelados</span>
              <strong>{r.cancelados}</strong>
              <small>{r.cancelados ? `${brl(r.cancelados_centavos)} que não entrou` : 'nenhum'}</small>
            </div>
          </div>

          {vazio ? (
            <p className="vazio">Ainda não há pedidos neste período. Cada pedido que chegar pela sua página entra aqui sozinho.</p>
          ) : (
            <>
              <section className="pp-cartao">
                <h2 className="pp-subtitulo">{periodo.agrupar === 'hora' ? 'Vendas por horário' : periodo.agrupar === 'mes' ? 'Vendas por mês' : periodo.agrupar === 'semana' ? 'Vendas por semana' : 'Vendas por dia'}</h2>
                <GraficoFaturamento pontos={pontos} comparar={periodo.agrupar !== 'hora' || r.faturado_anterior > 0} unidade={['pedido', 'pedidos']} />
              </section>

              {dados!.produtos.length > 0 && (
                <section className="pp-cartao">
                  <h2 className="pp-subtitulo">{comida ? 'O que mais saiu' : 'Produtos que mais venderam'}</h2>
                  <Barras itens={dados!.produtos.map((p) => ({ nome: p.nome, valor: p.valor, texto: `${brl(p.valor)} · ${p.quantidade}×` }))} />
                </section>
              )}

              <div className="pp-lado-a-lado">
                {dados!.pagamentos.length > 0 && (
                  <section className="pp-cartao">
                    <h2 className="pp-subtitulo">Como pagaram</h2>
                    <Barras itens={dados!.pagamentos.map((p) => ({ nome: PAGAMENTO[p.forma] ?? p.forma, valor: p.valor, texto: `${brl(p.valor)} · ${p.pedidos}` }))} />
                  </section>
                )}
                {dados!.bairros.length > 0 && (
                  <section className="pp-cartao">
                    <h2 className="pp-subtitulo">Bairros que mais pedem</h2>
                    <Barras itens={dados!.bairros.map((b) => ({ nome: b.nome, valor: b.pedidos, texto: `${b.pedidos} · ${brl(b.valor)}` }))} />
                  </section>
                )}
                {dados!.dias_semana.length > 0 && (
                  <section className="pp-cartao">
                    <h2 className="pp-subtitulo">Dias com mais pedidos</h2>
                    <Barras itens={[...dados!.dias_semana].sort((a, b) => b.atendimentos - a.atendimentos)
                      .map((d) => ({ nome: NOME_DIA_ISO[d.dia], valor: d.atendimentos, texto: String(d.atendimentos) }))} />
                  </section>
                )}
                {dados!.horas.length > 0 && (
                  <section className="pp-cartao">
                    <h2 className="pp-subtitulo">Horários de pico</h2>
                    <Barras itens={[...dados!.horas].sort((a, b) => b.atendimentos - a.atendimentos).slice(0, 6)
                      .map((h) => ({ nome: `${h.hora}h`, valor: h.atendimentos, texto: String(h.atendimentos) }))} />
                  </section>
                )}
              </div>
            </>
          )}
          <p className="aviso-suave">Conta todo pedido que chegou pela sua página, menos os cancelados, pelo valor total com a taxa de entrega. Pedido ainda não marcado como entregue entra na conta e aparece em "Em andamento".{mesa && ' Pedido na mesa só entra depois de pago, quando você fecha a comanda.'}</p>
        </>
      )}
    </>
  );
}
