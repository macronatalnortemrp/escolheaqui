// Ajustes: porta de entrada para Fidelidade, Aparência, Mensagens e Meu negócio, mais plano e sair.
import type { ReactNode } from 'react';
import { linkWhatsApp } from '../../lib/whatsapp.ts';
import { dataBr, situacaoDoPlano } from '../../lib/plano.ts';
import { WHATSAPP_VENDAS } from '../../landing/exemplos.ts';
import { sair } from '../../lib/sessao.ts';
import { ehDePedidos, podeTerMesa, type PropsTela, type Tela } from './tipos.ts';

const ITENS: { tela: Tela; nome: string; descricao: string; icone: ReactNode }[] = [
  { tela: 'aparencia', nome: 'Aparência', descricao: 'Logo, cores, fontes, fundo e frase de capa',
    icone: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></> },
  { tela: 'fidelidade', nome: 'Fidelidade', descricao: 'Cartão de carimbos, prêmio e clientes',
    icone: <><rect x="3" y="8" width="18" height="5" rx="1" /><path d="M5 13v8h14v-8M12 8v13M12 8c-2-5-7-4-5-1 1 1 3 1 5 1zM12 8c2-5 7-4 5-1-1 1-3 1-5 1z" /></> },
  { tela: 'entrega', nome: 'Entrega e pagamento', descricao: 'Retirada, taxas por bairro, Pix e formas de pagamento',
    icone: <><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></> },
  { tela: 'mesa', nome: 'Pedidos na mesa', descricao: 'Comandas, QR code da mesa e forma de receber',
    icone: <><path d="M3 9h18M5 9l-1 11M19 9l1 11M12 9v11M8 20h8" /><path d="M9 9V5h6v4" /></> },
  { tela: 'mensagens', nome: 'Mensagens', descricao: 'Confirmação e agradecimento no WhatsApp',
    icone: <path d="M4 5h16v11H8l-4 4z" /> },
  { tela: 'negocio', nome: 'Meu negócio', descricao: 'Nome, WhatsApp, endereço e link da página',
    icone: <><path d="M4 10l8-6 8 6v10H4z" /><path d="M10 20v-6h4v6" /></> },
];

const PLANO = { teste: 'Teste grátis', acabando: 'Teste grátis', pausada: 'Página pausada', ativo: 'Plano ativo', cortesia: 'Cortesia, sem vencimento', vencido: 'Plano vencido', desativado: 'Página desativada' } as const;

export function AbaAjustes({ negocio, irPara }: PropsTela) {
  // Mensagens personalizadas são da agenda; Entrega e pagamento, dos pedidos; Pedidos na mesa, da lanchonete
  const itens = ITENS.filter((i) => (ehDePedidos(negocio) ? i.tela !== 'mensagens' : i.tela !== 'entrega') && (i.tela !== 'mesa' || podeTerMesa(negocio)));
  const { tipo } = situacaoDoPlano(negocio);
  const data = negocio.vence_em && (tipo === 'pausada' || tipo === 'vencido' ? ` desde ${dataBr(negocio.vence_em)}` : ` até ${dataBr(negocio.vence_em)}`);
  return (
    <>
      <h1 className="titulo pp-titulo">Ajustes</h1>
      <nav className="pp-lista-ajustes" aria-label="Ajustes">
        {itens.map((i) => (
          <button key={i.tela} type="button" className="pp-ajuste" onClick={() => irPara(i.tela)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{i.icone}</svg>
            <span className="pp-item-nome">{i.nome}<small>{i.descricao}</small></span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        ))}
      </nav>
      <a className="botao secundario" href={`/${negocio.slug}`} target="_blank" rel="noopener">Ver minha página</a>
      <section className="pp-cartao pp-plano">
        <span className="aviso-suave">Seu plano</span>
        <strong>{PLANO[tipo]}{data}</strong>
        <a className="aviso-suave" href={linkWhatsApp(WHATSAPP_VENDAS, `Olá! Sou de ${negocio.nome} e quero falar sobre o meu plano no Escolhe Aqui.`)} target="_blank" rel="noopener">Renovar ou tirar dúvidas no WhatsApp</a>
      </section>
      <button type="button" className="pp-link-botao pp-sair" onClick={sair}>Sair da conta</button>
    </>
  );
}
