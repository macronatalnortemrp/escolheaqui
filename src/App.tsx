// Rotas: "/" (início da plataforma), "/demo" (vitrine dos componentes) e "/<slug>" (página do negócio).
// A regra em public/_redirects faz a hospedagem entregar o index.html para qualquer caminho.
import { estiloDaIdentidade, carregarFontesDaIdentidade } from './lib/identidade.ts';
import { useEffect, useState } from 'react';
import { carregarAgenda, type DadosAgenda } from './lib/api.ts';
import { Agendamento } from './paginas/Agendamento.tsx';
import { Demo } from './Demo.tsx';
import { Entrar } from './paginas/Entrar.tsx';
import { Plataforma } from './paginas/Plataforma.tsx';
import { Painel } from './paginas/Painel.tsx';
import { Convite } from './paginas/Convite.tsx';

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="aviso-pagina">
      <h1>{titulo}</h1>
      <p>{texto}</p>
    </main>
  );
}

function PaginaNegocio({ slug }: { slug: string }) {
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'nao-existe' | DadosAgenda>('carregando');

  useEffect(() => {
    carregarAgenda(slug)
      .then((d) => setEstado(d ?? 'nao-existe'))
      .catch(() => setEstado('erro'));
  }, [slug]);

  useEffect(() => {
    if (typeof estado !== 'object') return;
    document.title = `${estado.negocio.nome} | Escolhe Aqui`;
    carregarFontesDaIdentidade(estado.identidade);
  }, [estado]);

  if (estado === 'carregando') return <Aviso titulo="Carregando…" texto="" />;
  if (estado === 'erro') return <Aviso titulo="Não foi possível carregar" texto="Verifique sua internet e tente de novo." />;
  if (estado === 'nao-existe') return <Aviso titulo="Página não encontrada" texto="Confira o endereço com quem te enviou o link." />;

  if (!estado.negocio.modulos.includes('agendamento')) {
    return <Aviso titulo={estado.negocio.nome} texto="A página de pedidos deste negócio está quase pronta." />;
  }
  return (
    <div data-tema={estado.negocio.tema} className={estado.identidade?.textura_url ? 'com-textura' : undefined}
      style={estiloDaIdentidade(estado.identidade, estado.negocio.tema)}>
      <Agendamento dados={estado} />
    </div>
  );
}

export function App() {
  const caminho = window.location.pathname.replace(/\/+$/, '');
  const slug = caminho.split('/')[1] ?? '';

  if (!slug) return <Aviso titulo="Escolhe Aqui" texto="Pedidos e agendamentos que chegam direto no WhatsApp do seu negócio." />;
  if (slug === 'demo') return <Demo />;
  if (slug === 'entrar') return <Entrar />;
  if (slug === 'plataforma') return <Plataforma />;
  if (slug === 'painel') return <Painel />;
  if (slug === 'convite') return <Convite token={caminho.split('/')[2] ?? ''} />;
  return <PaginaNegocio slug={decodeURIComponent(slug).toLowerCase()} />;
}
