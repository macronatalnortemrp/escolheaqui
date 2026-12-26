// Página de um negócio em pausa (teste acabou ou suspenso). Não fala em pagamento, para não expor o dono,
// e deixa o cliente chamar no WhatsApp do negócio.
import type { NegocioPausado } from '../lib/api.ts';
import { estiloDaIdentidade } from '../lib/identidade.ts';
import { linkWhatsApp } from '../lib/whatsapp.ts';

export function Pausada({ negocio }: { negocio: NegocioPausado }) {
  return (
    <main className="pausada" data-tema={negocio.tema} style={estiloDaIdentidade(negocio.identidade, negocio.tema)}>
      <div>
        <strong>{negocio.nome}</strong>
        <h1 className="titulo">Voltamos em breve</h1>
        <p>Esta página está em pausa. Para falar com a gente, chame no WhatsApp.</p>
        <a className="botao" href={linkWhatsApp(negocio.whatsapp, `Olá! Vi a página de ${negocio.nome} e quero falar com vocês.`)} target="_blank" rel="noopener">Chamar no WhatsApp</a>
      </div>
    </main>
  );
}
