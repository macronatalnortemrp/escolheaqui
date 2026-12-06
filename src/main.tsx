import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './temas/temas.css';
import './componentes/componentes.css';
import { Demo } from './Demo.tsx';

// Por enquanto abre a vitrine dos componentes. As rotas reais
// (página pública /:slug, /painel e /plataforma) entram na próxima etapa.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
