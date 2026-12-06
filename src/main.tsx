import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './temas/temas.css';
import './componentes/componentes.css';
import './paginas/paginas.css';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
