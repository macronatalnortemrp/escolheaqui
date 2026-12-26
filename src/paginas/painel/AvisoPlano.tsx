// Fim do teste grátis no painel do dono: aviso nos últimos 10 dias e, depois, a página pausada.
import { linkWhatsApp } from '../../lib/whatsapp.ts';
import { dataBr, PRECO_MENSAL, situacaoDoPlano } from '../../lib/plano.ts';
import { WHATSAPP_VENDAS } from '../../landing/exemplos.ts';
import { ehDePedidos, type NegocioPainel } from './tipos.ts';

export function AvisoPlano({ negocio }: { negocio: NegocioPainel }) {
  const s = situacaoDoPlano(negocio);
  if (s.tipo !== 'acabando' && s.tipo !== 'pausada') return null;
  const assinar = linkWhatsApp(WHATSAPP_VENDAS, `Olá! Sou de ${negocio.nome} e quero assinar o Escolhe Aqui por ${PRECO_MENSAL} por mês. Meu link é ${window.location.host}/${negocio.slug}`);
  const guardados = ehDePedidos(negocio) ? 'pedidos' : 'horários';
  if (s.tipo === 'pausada') {
    return (
      <section className="pp-cartao pp-fim pausada-aviso">
        <h2 className="titulo pp-titulo">Sua página está pausada</h2>
        <p>{negocio.status === 'teste' && negocio.vence_em ? `O teste grátis acabou em ${dataBr(negocio.vence_em)}. ` : ''}Seus itens, {guardados}, fotos e clientes continuam guardados.</p>
        <p>Assine para voltar ao ar com tudo como estava.</p>
        <a className="botao" href={assinar} target="_blank" rel="noopener">Assinar por {PRECO_MENSAL} por mês</a>
        <p className="aviso-suave centro">Abre o WhatsApp do Escolhe Aqui</p>
      </section>
    );
  }
  const quando = s.dias === 0 ? 'hoje' : s.dias === 1 ? 'amanhã' : `em ${s.dias} dias`;
  return (
    <section className="pp-cartao pp-fim">
      <h2 className="pp-subtitulo">Seu teste grátis acaba {quando}</h2>
      <p>Sua página fica no ar até {dataBr(negocio.vence_em!)}. Para continuar depois, são {PRECO_MENSAL} por mês.</p>
      <a className="botao" href={assinar} target="_blank" rel="noopener">Quero continuar</a>
      <p className="aviso-suave centro">Abre o WhatsApp do Escolhe Aqui</p>
    </section>
  );
}
