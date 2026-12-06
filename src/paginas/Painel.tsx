// /painel: painel do dono do negócio, com abas (agenda, dados do negócio, serviços, equipe e horários).
// O admin abre o painel de qualquer negócio por /painel?negocio=<id> e faz tudo o que o dono faz,
// e ainda muda o link, a situação e o vencimento.
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.ts';
import { sair, useSessao } from '../lib/sessao.ts';
import { CAMPOS_NEGOCIO, type NegocioPainel } from './painel/tipos.ts';
import { AbaAgenda } from './painel/AbaAgenda.tsx';
import { AbaNegocio } from './painel/AbaNegocio.tsx';
import { AbaServicos } from './painel/AbaServicos.tsx';
import { AbaEquipe } from './painel/AbaEquipe.tsx';

type Aba = 'agenda' | 'pedidos' | 'negocio' | 'servicos' | 'equipe';

function abasDo(n: NegocioPainel): { id: Aba; nome: string }[] {
  const agenda = n.modulos.includes('agendamento');
  return [
    ...(agenda ? [{ id: 'agenda' as Aba, nome: 'Agenda' }] : [{ id: 'pedidos' as Aba, nome: 'Pedidos' }]),
    ...(agenda ? [{ id: 'servicos' as Aba, nome: 'Serviços' }, { id: 'equipe' as Aba, nome: 'Equipe e horários' }] : []),
    { id: 'negocio', nome: 'Meu negócio' },
  ];
}

export function Painel() {
  const sessao = useSessao();
  const [negocio, setNegocio] = useState<NegocioPainel | null>(null);
  const [semNegocio, setSemNegocio] = useState(false);
  const [comoAdmin, setComoAdmin] = useState(false);
  const [aba, setAba] = useState<Aba | null>(() => new URLSearchParams(window.location.search).get('aba') as Aba | null);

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
      setComoAdmin(admin);
      setNegocio(n as NegocioPainel);
    })();
  }, [sessao]);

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

  const abas = abasDo(negocio);
  const atual = abas.find((a) => a.id === aba)?.id ?? abas[0].id;
  const irPara = (id: Aba) => {
    setAba(id);
    const url = new URL(window.location.href);
    url.searchParams.set('aba', id);
    window.history.replaceState(null, '', url);
    window.scrollTo(0, 0);
  };

  return (
    <div className="pp">
      {comoAdmin && (
        <div className="pp-faixa-admin" role="note">
          <span>Você está no painel de <strong>{negocio.nome}</strong> como administrador. O que salvar aqui muda o negócio do cliente.</span>
          <a href="/plataforma">Voltar para a plataforma</a>
        </div>
      )}
      <header className="pp-topo">
        <span className="pp-marca">{negocio.nome}</span>
        <nav className="pp-acoes">
          {sessao.ehAdmin && !comoAdmin && <a className="pp-acao" href="/plataforma">Plataforma</a>}
          <a className="pp-acao" href={`/${negocio.slug}`} target="_blank" rel="noopener">Minha página</a>
          <button type="button" className="pp-acao" onClick={sair}>Sair</button>
        </nav>
        <nav className="pp-abas" aria-label="Seções do painel">
          {abas.map((a) => (
            <button key={a.id} type="button" className="pp-aba" aria-current={atual === a.id ? 'page' : undefined} onClick={() => irPara(a.id)}>
              {a.nome}
            </button>
          ))}
        </nav>
      </header>
      <main className="pp-conteudo">
        {atual === 'agenda' && <AbaAgenda negocio={negocio} />}
        {atual === 'pedidos' && (
          <section className="pp-cartao"><h1 className="titulo pp-titulo">Pedidos</h1><p className="aviso-suave">A tela de pedidos chega na próxima etapa. Enquanto isso, ajuste os dados em Meu negócio.</p></section>
        )}
        {atual === 'servicos' && <AbaServicos negocio={negocio} />}
        {atual === 'equipe' && <AbaEquipe negocio={negocio} />}
        {atual === 'negocio' && <AbaNegocio key={negocio.id} negocio={negocio} ehAdmin={comoAdmin || sessao.ehAdmin} aoSalvar={setNegocio} />}
      </main>
    </div>
  );
}
