// /painel: painel do dono do negócio. Menu embaixo: Agenda, Serviços, Equipe (agendamento) ou Pedidos e Produtos (loja,
// lanchonete; com Comandas entre eles quando o dono liga os pedidos na mesa), mais Faturamento e Ajustes. Fidelidade, Aparência, Mensagens, Entrega e pagamento e Meu negócio ficam dentro de Ajustes.
// O admin abre o painel de qualquer negócio por /painel?negocio=<id>, faz tudo o que o dono faz
// e ainda muda o link, a situação e o vencimento.
import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase.ts';
import { sair, useSessao } from '../lib/sessao.ts';
import { CAMPOS_MESA, type ConfigMesa } from '../lib/mesa.ts';
import { CAMPOS_NEGOCIO, DENTRO_DE_AJUSTES, ehDePedidos, podeTerMesa, type NegocioPainel, type Tela, type TopoDaTela } from './painel/tipos.ts';
import { AvisoPlano } from './painel/AvisoPlano.tsx';
import { AbaAgenda } from './painel/AbaAgenda.tsx';
import { AbaNegocio } from './painel/AbaNegocio.tsx';
import { AbaServicos } from './painel/AbaServicos.tsx';
import { AbaEquipe } from './painel/AbaEquipe.tsx';
import { AbaAjustes } from './painel/AbaAjustes.tsx';
import { AbaAparencia } from './painel/AbaAparencia.tsx';
import { AbaMensagens } from './painel/AbaMensagens.tsx';
import { AbaFaturamento } from './painel/AbaFaturamento.tsx';
import { AbaFaturamentoPedidos } from './painel/AbaFaturamentoPedidos.tsx';
import { AbaPedidos } from './painel/AbaPedidos.tsx';
import { AbaComandas } from './painel/AbaComandas.tsx';
import { AbaMesa } from './painel/AbaMesa.tsx';
import { AbaProdutos } from './painel/AbaProdutos.tsx';
import { AbaEntrega } from './painel/AbaEntrega.tsx';
import { AbaFidelidade } from './painel/AbaFidelidade.tsx';

const ICONES: Record<string, ReactNode> = {
  agenda: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  pedidos: <><path d="M6 3h12l1 18H5z" /><path d="M9 7a3 3 0 0 0 6 0" /></>,
  comandas: <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  servicos: <path d="M4 6h16M4 12h16M4 18h10" />,
  produtos: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="8" cy="8" r="1.5" /></>,
  equipe: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  faturamento: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  ajustes: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>,
};

function menuDo(n: NegocioPainel, mesa: ConfigMesa | null): { id: Tela; nome: string }[] {
  const agenda = n.modulos.includes('agendamento');
  return agenda
    ? [{ id: 'agenda', nome: 'Agenda' }, { id: 'servicos', nome: 'Serviços' }, { id: 'equipe', nome: 'Equipe' }, { id: 'faturamento', nome: 'Faturamento' }, { id: 'ajustes', nome: 'Ajustes' }]
    : [{ id: 'pedidos', nome: 'Pedidos' }, ...(mesa?.ativo ? [{ id: 'comandas' as Tela, nome: 'Comandas' }] : []), { id: 'produtos', nome: n.tema === 'comida' ? 'Cardápio' : 'Produtos' }, { id: 'faturamento', nome: 'Faturamento' }, { id: 'ajustes', nome: 'Ajustes' }];
}

const TITULO_SUB: Partial<Record<Tela, string>> = { aparencia: 'Aparência', mensagens: 'Mensagens', negocio: 'Meu negócio', entrega: 'Entrega e pagamento', fidelidade: 'Fidelidade', mesa: 'Pedidos na mesa' };

export function Painel() {
  const sessao = useSessao();
  const [negocio, setNegocio] = useState<NegocioPainel | null>(null);
  const [mesa, setMesa] = useState<ConfigMesa | null>(null);
  const [topo, setTopo] = useState<TopoDaTela | null>(null);
  const [semNegocio, setSemNegocio] = useState(false);
  const [comoAdmin, setComoAdmin] = useState(false);
  const [tela, setTela] = useState<Tela | null>(() => new URLSearchParams(window.location.search).get('aba') as Tela | null);

  // Qual negócio abrir: o do dono logado, ou o escolhido pelo admin
  useEffect(() => {
    if (sessao.carregando) return;
    if (!sessao.usuario) {
      window.location.assign('/entrar?voltar=' + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    (async () => {
      let id = new URLSearchParams(window.location.search).get('negocio');
      const admin = Boolean(id && sessao.ehAdmin);
      if (!admin) {
        const { data } = await supabase.from('membros').select('negocio_id').eq('usuario_id', sessao.usuario!.id).limit(1);
        id = data?.[0]?.negocio_id ?? null;
      }
      if (!id) return setSemNegocio(true);
      const { data: n } = await supabase.from('negocios').select(CAMPOS_NEGOCIO).eq('id', id).maybeSingle();
      if (!n) return setSemNegocio(true);
      if (podeTerMesa(n as NegocioPainel)) {
        const { data: m } = await supabase.from('atendimento_mesa').select(CAMPOS_MESA).eq('negocio_id', id).maybeSingle();
        setMesa((m as ConfigMesa | null) ?? null);
      }
      setComoAdmin(admin);
      setNegocio(n as NegocioPainel);
    })();
  }, [sessao]);

  // O botão "voltar" do celular volta para a aba de antes, em vez de deixar a tela diferente do endereço
  useEffect(() => {
    const aoVoltar = () => setTela(new URLSearchParams(window.location.search).get('aba') as Tela | null);
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);

  if (sessao.carregando || !sessao.usuario || (!negocio && !semNegocio)) {
    return <div className="pp pp-centro"><p className="aviso-suave">Carregando…</p></div>;
  }
  if (semNegocio || !negocio) {
    return (
      <div className="pp pp-centro">
        <div className="pp-cartao">
          <h1 className="titulo pp-titulo">Nenhum negócio ligado</h1>
          <p className="aviso-suave">A sua conta ainda não está ligada a nenhum negócio. Use o link de convite que você recebeu ou crie a sua página.</p>
          {!sessao.ehAdmin && <a className="botao" href="/cadastro">Criar minha página</a>}
          {sessao.ehAdmin && <a className="botao" href="/plataforma">Ir para a plataforma</a>}
          <button type="button" className="pp-link-botao" onClick={sair}>Sair</button>
        </div>
      </div>
    );
  }

  const menu = menuDo(negocio, mesa);
  const valida = (t: Tela | null) => t && (menu.some((m) => m.id === t) || (DENTRO_DE_AJUSTES.includes(t) && (t !== 'mesa' || podeTerMesa(negocio))));
  const atual: Tela = valida(tela) ? tela! : menu[0].id;
  const realcado = DENTRO_DE_AJUSTES.includes(atual) ? 'ajustes' : atual;
  const irPara = (t: Tela) => {
    setTela(t);
    const url = new URL(window.location.href);
    url.searchParams.set('aba', t);
    window.history.replaceState(null, '', url);
    window.scrollTo(0, 0);
  };
  const props = { negocio, ehAdmin: comoAdmin || sessao.ehAdmin, aoSalvar: setNegocio, irPara, mesa, aoSalvarMesa: setMesa, definirTopo: setTopo };
  const sub = topo ?? (TITULO_SUB[atual] ? { titulo: TITULO_SUB[atual], aoVoltar: () => irPara('ajustes') } : null);

  return (
    <div className={topo?.semMenu ? 'pp' : 'pp pp-com-menu'}>
      {comoAdmin && (
        <div className="pp-faixa-admin" role="note">
          <span>Você está no painel de <strong>{negocio.nome}</strong> como administrador. O que salvar aqui muda o negócio do cliente.</span>
          <a href="/plataforma">Voltar para a plataforma</a>
        </div>
      )}
      <header className="pp-topo">
        {sub ? (
          <span className="pp-voltar-titulo">
            <button type="button" className="pp-voltar" aria-label="Voltar" onClick={sub.aoVoltar}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <span>{sub.titulo}</span>
          </span>
        ) : (
          <span className="pp-marca">{negocio.nome}</span>
        )}
        {!topo && <a className="pp-acao" href={`/${negocio.slug}`} target="_blank" rel="noopener">Minha página</a>}
      </header>
      {!topo?.semMenu && <nav className="pp-menu" aria-label="Menu do painel">
        {menu.map((m) => (
          <button key={m.id} type="button" className="pp-menu-item" aria-current={realcado === m.id ? 'page' : undefined} onClick={() => irPara(m.id)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[m.id]}</svg>
            {m.nome}
          </button>
        ))}
      </nav>}
      <main className="pp-conteudo">
        {atual === menu[0].id && <AvisoPlano negocio={negocio} />}
        {atual === 'agenda' && <AbaAgenda {...props} />}
        {atual === 'pedidos' && <AbaPedidos {...props} />}
        {atual === 'comandas' && <AbaComandas key={negocio.id} {...props} />}
        {atual === 'mesa' && <AbaMesa key={negocio.id} {...props} />}
        {atual === 'produtos' && <AbaProdutos negocio={negocio} />}
        {atual === 'entrega' && <AbaEntrega key={negocio.id} {...props} />}
        {atual === 'servicos' && <AbaServicos negocio={negocio} />}
        {atual === 'equipe' && <AbaEquipe negocio={negocio} />}
        {atual === 'faturamento' && (ehDePedidos(negocio)
          ? <AbaFaturamentoPedidos {...props} />
          : <AbaFaturamento {...props} />)}
        {atual === 'ajustes' && <AbaAjustes {...props} />}
        {atual === 'aparencia' && <AbaAparencia key={negocio.id} {...props} />}
        {atual === 'mensagens' && <AbaMensagens key={negocio.id} {...props} />}
        {atual === 'fidelidade' && <AbaFidelidade key={negocio.id} {...props} />}
        {atual === 'negocio' && <AbaNegocio key={negocio.id} {...props} />}
      </main>
    </div>
  );
}
