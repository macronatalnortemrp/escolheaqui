// /painel: painel do dono do negócio. Por enquanto, a agenda (confirmar, cancelar, avisar o cliente).
// O admin também abre o painel de qualquer negócio por /painel?negocio=<id>.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.ts';
import { sair, useSessao } from '../lib/sessao.ts';
import { proximosDias, hojeNoFuso, lerPeriodo } from '../lib/datas.ts';
import { brl, dataCurta, hora, telefoneBonito } from '../lib/formatar.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';

interface NegocioPainel {
  id: string;
  nome: string;
  slug: string;
  modulos: string[];
  fuso: string;
}

interface Agendamento {
  id: string;
  numero: number;
  periodo: string;
  servicos: { nome: string }[];
  valor_centavos: number;
  local: 'estabelecimento' | 'domicilio';
  endereco: string | null;
  cor_esmalte: string | null;
  observacao: string | null;
  cliente_nome: string;
  cliente_tel: string;
  status: 'pendente' | 'confirmado' | 'concluido' | 'cancelado';
  profissionais: { nome: string } | null;
}

const STATUS = {
  pendente: 'Esperando confirmação',
  confirmado: 'Confirmado',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
} as const;

export function Painel() {
  const sessao = useSessao();
  const [negocio, setNegocio] = useState<NegocioPainel | null>(null);
  const [semNegocio, setSemNegocio] = useState(false);
  const [agenda, setAgenda] = useState<Agendamento[] | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [erro, setErro] = useState('');

  // Qual negócio abrir: o do dono logado, ou o escolhido pelo admin
  useEffect(() => {
    if (sessao.carregando) return;
    if (!sessao.usuario) {
      window.location.assign('/entrar?voltar=' + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    (async () => {
      let id = new URLSearchParams(window.location.search).get('negocio');
      if (!id || !sessao.ehAdmin) {
        const { data } = await supabase.from('membros').select('negocio_id').eq('usuario_id', sessao.usuario!.id).limit(1);
        id = data?.[0]?.negocio_id ?? null;
      }
      if (!id) return setSemNegocio(true);
      const { data: n } = await supabase.from('negocios').select('id, nome, slug, modulos, fuso').eq('id', id).maybeSingle();
      if (!n) return setSemNegocio(true);
      setNegocio(n as NegocioPainel);
      setDia(hojeNoFuso((n as NegocioPainel).fuso));
    })();
  }, [sessao]);

  const dias = useMemo(() => (negocio ? proximosDias(negocio.fuso, 14) : []), [negocio]);

  const carregarAgenda = useCallback(async () => {
    if (!negocio) return;
    const inicio = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
    const fim = new Date(Date.now() + 16 * 24 * 3600 * 1000).toISOString();
    const { data, error } = await supabase
      .from('agendamentos')
      .select('id, numero, periodo, servicos, valor_centavos, local, endereco, cor_esmalte, observacao, cliente_nome, cliente_tel, status, profissionais(nome)')
      .eq('negocio_id', negocio.id)
      .neq('status', 'cancelado')
      .overlaps('periodo', `[${inicio},${fim})`)
      .order('periodo');
    if (error) return setErro('Não foi possível carregar a agenda.');
    setAgenda((data ?? []) as unknown as Agendamento[]);
  }, [negocio]);

  useEffect(() => { void carregarAgenda(); }, [carregarAgenda]);

  async function mudarStatus(a: Agendamento, status: Agendamento['status']) {
    setErro('');
    const { error } = await supabase.from('agendamentos').update({ status }).eq('id', a.id);
    if (error) return setErro('Não foi possível atualizar. Tente de novo.');
    setCancelando(null);
    void carregarAgenda();
  }

  if (sessao.carregando || !sessao.usuario || (!negocio && !semNegocio)) {
    return <div className="pp pp-centro"><p className="aviso-suave">Carregando…</p></div>;
  }
  if (semNegocio || !negocio) {
    return (
      <div className="pp pp-centro">
        <div className="pp-cartao">
          <h1 className="titulo pp-titulo">Nenhum negócio ligado</h1>
          <p className="aviso-suave">A sua conta ainda não está ligada a nenhum negócio. Use o link de convite que você recebeu.</p>
          {sessao.ehAdmin && <a className="botao" href="/plataforma">Ir para a plataforma</a>}
          <button type="button" className="pp-link-botao" onClick={sair}>Sair</button>
        </div>
      </div>
    );
  }

  const doDia = (agenda ?? []).filter((a) => hojeNoFuso(negocio.fuso, lerPeriodo(a.periodo)[0]) === dia);
  const pendentes = (agenda ?? []).filter((a) => a.status === 'pendente' && lerPeriodo(a.periodo)[1] > new Date()).length;
  const porDia = (iso: string) => (agenda ?? []).filter((a) => hojeNoFuso(negocio.fuso, lerPeriodo(a.periodo)[0]) === iso).length;

  return (
    <div className="pp">
      <header className="pp-topo">
        <span className="pp-marca">{negocio.nome}</span>
        <nav className="pp-acoes">
          {sessao.ehAdmin && <a className="pp-acao" href="/plataforma">Plataforma</a>}
          <a className="pp-acao" href={`/${negocio.slug}`} target="_blank" rel="noopener">Minha página</a>
          <button type="button" className="pp-acao" onClick={sair}>Sair</button>
        </nav>
      </header>
      <main className="pp-conteudo">
        {!negocio.modulos.includes('agendamento') ? (
          <section className="pp-cartao"><h1 className="titulo pp-titulo">Pedidos</h1><p className="aviso-suave">A tela de pedidos chega na próxima etapa.</p></section>
        ) : (
          <>
            <h1 className="titulo pp-titulo">Agenda</h1>
            {pendentes > 0 && (
              <p className="pp-alerta">{pendentes === 1 ? '1 horário esperando' : `${pendentes} horários esperando`} sua confirmação.</p>
            )}
            {erro && <p className="erro" role="alert">{erro}</p>}
            <div className="faixa" role="group" aria-label="Dia">
              {dias.map((d) => (
                <button key={d.iso} type="button" className="dia" aria-pressed={dia === d.iso} onClick={() => setDia(d.iso)}>
                  <span>{d.rotulo}</span><strong>{d.numero}</strong>
                  <small className="pp-contagem">{porDia(d.iso) || ''}</small>
                </button>
              ))}
            </div>
            {agenda === null && <p className="aviso-suave">Carregando agenda…</p>}
            {agenda !== null && doDia.length === 0 && <p className="vazio">Nenhum agendamento neste dia.</p>}
            <ul className="pp-lista">
              {doDia.map((a) => {
                const [ini, fim] = lerPeriodo(a.periodo);
                const quando = `${dataCurta(ini, negocio.fuso)} às ${hora(ini, negocio.fuso)}`;
                const msg = a.status === 'pendente' || a.status === 'confirmado'
                  ? `Olá, ${a.cliente_nome.split(' ')[0]}! Seu horário em ${negocio.nome} está confirmado: ${quando}. Até lá!`
                  : `Olá, ${a.cliente_nome.split(' ')[0]}! Obrigado pela visita em ${negocio.nome}.`;
                return (
                  <li key={a.id} className={`pp-item pp-ag ${a.status}`}>
                    <div className="pp-item-topo">
                      <span className="pp-hora">{hora(ini, negocio.fuso)}<small>até {hora(fim, negocio.fuso)}</small></span>
                      <span className="pp-item-nome">{a.cliente_nome}
                        <small>{a.servicos.map((s) => s.nome).join(', ')}{a.profissionais ? ` · com ${a.profissionais.nome}` : ''}</small>
                      </span>
                      <span className={`pp-chip ${a.status}`}>{STATUS[a.status]}</span>
                    </div>
                    <dl className="pp-detalhes">
                      <dt>WhatsApp</dt><dd>{telefoneBonito(a.cliente_tel)}</dd>
                      <dt>Local</dt><dd>{a.local === 'domicilio' ? `Em casa: ${a.endereco ?? ''}` : 'No estabelecimento'}</dd>
                      {a.cor_esmalte && <><dt>Esmalte</dt><dd>{a.cor_esmalte}</dd></>}
                      {a.observacao && <><dt>Pedido</dt><dd>{a.observacao}</dd></>}
                      <dt>Valor</dt><dd>{brl(a.valor_centavos)} · nº {a.numero}</dd>
                    </dl>
                    <div className="pp-acoes">
                      {a.status === 'pendente' && (
                        <button type="button" className="botao" onClick={() => mudarStatus(a, 'confirmado')}>Confirmar</button>
                      )}
                      <a className="botao whatsapp" href={linkWhatsApp(a.cliente_tel, msg)} target="_blank" rel="noopener">Avisar no WhatsApp</a>
                      {a.status !== 'concluido' && fim < new Date() && (
                        <button type="button" className="botao secundario" onClick={() => mudarStatus(a, 'concluido')}>Marcar como atendido</button>
                      )}
                      {cancelando === a.id ? (
                        <button type="button" className="botao perigo" onClick={() => mudarStatus(a, 'cancelado')}>Sim, cancelar e liberar o horário</button>
                      ) : (
                        a.status !== 'concluido' && <button type="button" className="pp-link-botao" onClick={() => setCancelando(a.id)}>Cancelar</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
