// Rotas do sistema: "/demo" (vitrine dos componentes) e "/<slug>" (página do negócio: agendamento ou pedidos).
// A regra em public/_redirects faz a hospedagem entregar o index.html para qualquer caminho.
import { estiloDaIdentidade, carregarFontesDaIdentidade } from './lib/identidade.ts';
import { useEffect, useState } from 'react';
import { carregarPagina, type DadosPagina } from './lib/api.ts';
import { Agendamento } from './paginas/Agendamento.tsx';
import { Loja } from './paginas/Loja.tsx';
import { Demo } from './Demo.tsx';
import { Entrar } from './paginas/Entrar.tsx';
import { Plataforma } from './paginas/Plataforma.tsx';
import { Painel } from './paginas/Painel.tsx';
import { Convite } from './paginas/Convite.tsx';
import { Cadastro } from './paginas/Cadastro.tsx';
import { Pausada } from './paginas/Pausada.tsx';
import { NovaSenha } from './paginas/NovaSenha.tsx';

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="aviso-pagina">
      <h1>{titulo}</h1>
      <p>{texto}</p>
    </main>
  );
}

function PaginaNegocio({ slug }: { slug: string }) {
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'nao-existe' | DadosPagina>('carregando');

  useEffect(() => {
    carregarPagina(slug)
      .then((d) => setEstado(d ?? 'nao-existe'))
      .catch(() => setEstado('erro'));
  }, [slug]);

  useEffect(() => {
    if (typeof estado !== 'object') return;
    const { nome, identidade } = estado.tipo === 'pausada' ? estado.negocio : { nome: estado.dados.negocio.nome, identidade: estado.dados.identidade };
    document.title = `${nome} | Escolhe Aqui`;
    carregarFontesDaIdentidade(identidade);
  }, [estado]);

  if (estado === 'carregando') return <Aviso titulo="Carregando…" texto="" />;
  if (estado === 'erro') return <Aviso titulo="Não foi possível carregar" texto="Verifique sua internet e tente de novo." />;
  if (estado === 'nao-existe') return <Aviso titulo="Página não encontrada" texto="Confira o endereço com quem te enviou o link." />;
  if (estado.tipo === 'pausada') return <Pausada negocio={estado.negocio} />;

  const { negocio, identidade } = estado.dados;
  return (
    <div data-tema={negocio.tema} className={identidade?.textura_url ? 'com-textura' : undefined}
      style={estiloDaIdentidade(identidade, negocio.tema)}>
      {estado.tipo === 'agenda' ? <Agendamento dados={estado.dados} /> : <Loja dados={estado.dados} />}
    </div>
  );
}

export function App() {
  const caminho = window.location.pathname.replace(/\/+$/, '');
  const slug = caminho.split('/')[1] ?? '';

  // Link de senha nova que caiu em outro endereço (ex.: a página inicial): leva para a tela certa
  if (slug !== 'nova-senha' && /type=recovery/.test(window.location.hash)) {
    window.location.replace(`/nova-senha${window.location.hash}`);
    return null;
  }
  if (slug === 'nova-senha') return <NovaSenha />;
  // "/" é a landing (escolheaqui.html, via public/_redirects). Aqui só se chega no servidor local, que não lê essa regra.
  if (!slug) {
    window.location.replace('/escolheaqui.html');
    return null;
  }
  if (slug === 'demo') return <Demo />;
  if (slug === 'cadastro') return <Cadastro />;
  if (slug === 'entrar') return <Entrar />;
  if (slug === 'plataforma') return <Plataforma />;
  if (slug === 'painel') return <Painel />;
  if (slug === 'convite') return <Convite token={caminho.split('/')[2] ?? ''} />;
  return <PaginaNegocio slug={decodeURIComponent(slug).toLowerCase()} />;
}
