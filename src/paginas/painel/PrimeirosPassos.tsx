// "Deixe sua página pronta": o link da página e o que ainda falta configurar. Some quando está tudo feito.
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { dataBr, situacaoDoPlano } from '../../lib/plano.ts';
import { ehDePedidos, type NegocioPainel, type Tela } from './tipos.ts';

export function PrimeirosPassos({ negocio, irPara }: { negocio: NegocioPainel; irPara: (t: Tela) => void }) {
  const [contagem, setContagem] = useState<{ itens: number; horarios: number; aparencia: boolean } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const pedidos = ehDePedidos(negocio);
  useEffect(() => {
    void Promise.all([
      supabase.from('itens').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id).eq('tipo', pedidos ? 'produto' : 'servico').eq('ativo', true),
      supabase.from('expedientes').select('id', { count: 'exact', head: true }).eq('negocio_id', negocio.id),
      supabase.from('identidades').select('logo_url, cor_destaque, fonte_titulo').eq('negocio_id', negocio.id).maybeSingle(),
    ]).then(([s, h, i]) => {
      const id = i.data as { logo_url: string | null; cor_destaque: string | null; fonte_titulo: string | null } | null;
      setContagem({ itens: s.count ?? 0, horarios: h.count ?? 0, aparencia: Boolean(id && (id.logo_url || id.cor_destaque || id.fonte_titulo)) });
    });
  }, [negocio.id, pedidos]);
  if (!contagem) return null;

  const cardapio = negocio.tema === 'comida';
  const itens: { feito: boolean; nome: string; tela: Tela }[] = [
    { feito: contagem.aparencia, nome: 'Logo, cores e letra', tela: 'aparencia' },
    ...(pedidos ? [
      { feito: contagem.itens > 0, nome: cardapio ? 'Montar o cardápio' : 'Cadastrar produtos', tela: 'produtos' as const },
      { feito: !negocio.formas_pagamento.includes('pix') || Boolean(negocio.pix_chave), nome: 'Entrega e pagamento', tela: 'entrega' as const },
      { feito: Boolean(negocio.endereco), nome: 'Endereço', tela: 'negocio' as const },
    ] : [
      { feito: contagem.itens > 0, nome: 'Conferir os preços e ligar os serviços', tela: 'servicos' as const },
      { feito: contagem.horarios > 0, nome: 'Dias e horários de trabalho', tela: 'equipe' as const },
      { feito: Boolean(negocio.endereco), nome: 'Endereço', tela: 'negocio' as const },
      { feito: Boolean(negocio.mensagens.confirmacao || negocio.mensagens.agradecimento), nome: 'Mensagens para os clientes', tela: 'mensagens' as const },
    ]),
  ];
  const feitos = itens.filter((i) => i.feito).length;
  if (feitos === itens.length) return null;

  const plano = situacaoDoPlano(negocio);
  const link = `${window.location.host}/${negocio.slug}`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(`https://${link}`); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sem permissão: o link continua visível */ }
  };
  return (
    <>
      {/* Só para quem ainda não abriu para os clientes: depois do primeiro item, o link já está em uso */}
      {contagem.itens === 0 && plano.tipo !== 'pausada' && (
        <section className="pp-cartao pp-convite">
          <h2 className="pp-subtitulo">Sua página já existe</h2>
          <code className="pp-link">{link}</code>
          <p className="aviso-suave">Termine os passos abaixo e mande este link para os seus clientes.</p>
          <div className="pp-acoes">
            <a className="botao" href={`/${negocio.slug}`} target="_blank" rel="noopener">Ver minha página</a>
            <button type="button" className="botao secundario" onClick={copiar}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
          </div>
        </section>
      )}
      <section className="pp-cartao pp-pendencias">
        <div className="pp-pendencias-topo"><strong>Deixe sua página pronta</strong><span className="aviso-suave">{feitos} de {itens.length}</span></div>
        <div className="pp-progresso" role="progressbar" aria-valuemin={0} aria-valuemax={itens.length} aria-valuenow={feitos} aria-label="Configuração da página">
          <span style={{ width: `${(feitos / itens.length) * 100}%` }} />
        </div>
        <ul>
          {itens.map((i) => (
            <li key={i.nome}>{i.feito
              ? <span className="feito">{i.nome}</span>
              : <button type="button" className="pp-link-forte" onClick={() => irPara(i.tela)}>{i.nome}</button>}</li>
          ))}
        </ul>
        {plano.tipo === 'teste' && negocio.vence_em && <p className="pp-teste"><span>Teste grátis até {dataBr(negocio.vence_em)}</span><span className="pp-chip">{plano.texto}</span></p>}
      </section>
    </>
  );
}
