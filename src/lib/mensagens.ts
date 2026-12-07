// Mensagens que o dono manda para o cliente pelo WhatsApp, com textos personalizáveis.
// O dono escreve {cliente}, {dia}... e o sistema troca pelas informações do agendamento.

export type TipoMensagem = 'confirmacao' | 'agradecimento';

export const VARIAVEIS = [
  { chave: 'cliente', rotulo: 'Nome do cliente' },
  { chave: 'dia', rotulo: 'Dia' },
  { chave: 'hora', rotulo: 'Hora' },
  { chave: 'servicos', rotulo: 'Serviços' },
  { chave: 'profissional', rotulo: 'Quem atende' },
  { chave: 'valor', rotulo: 'Valor' },
  { chave: 'endereco', rotulo: 'Endereço' },
  { chave: 'negocio', rotulo: 'Nome do negócio' },
] as const;

export type DadosMensagem = Record<(typeof VARIAVEIS)[number]['chave'], string>;

export const MODELOS: Record<TipoMensagem, string> = {
  confirmacao:
    'Olá, {cliente}! Seu horário em {negocio} está confirmado:\n{dia} às {hora}, com {profissional}.\n{servicos} · {valor}\n{endereco}\n\nSe precisar remarcar, é só responder aqui.',
  agradecimento:
    'Obrigado pela visita, {cliente}! Foi um prazer atender você em {negocio}.\nAté a próxima!',
};

/** Texto que vale para o negócio: o personalizado, se houver, senão o padrão. */
export function textoDaMensagem(tipo: TipoMensagem, personalizadas: Partial<Record<TipoMensagem, string>> | null | undefined): string {
  const t = personalizadas?.[tipo]?.trim();
  return t ? t : MODELOS[tipo];
}

/**
 * Troca {cliente}, {dia}... pelos dados. Variável desconhecida fica como está.
 * Linhas que ficaram vazias porque a informação não existe (ex.: sem endereço) somem.
 */
export function preencherMensagem(texto: string, dados: Partial<DadosMensagem>): string {
  return texto
    .split('\n')
    .map((linha) => {
      let vazia = false;
      const nova = linha.replace(/\{(\w+)\}/g, (inteiro, chave: string) => {
        if (!(chave in dados)) return VARIAVEIS.some((v) => v.chave === chave) ? ((vazia = true), '') : inteiro;
        const valor = dados[chave as keyof DadosMensagem] ?? '';
        if (!valor) vazia = true;
        return valor;
      });
      // Linha que só tinha variáveis vazias (e pontuação) é removida
      return vazia && !/[\p{L}\p{N}]/u.test(nova) ? null : nova.replace(/\s+([,.!?])/g, '$1').replace(/ {2,}/g, ' ');
    })
    .filter((l): l is string => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------------------------------------------------------------- pedidos

export type StatusPedido = 'novo' | 'separando' | 'pronto' | 'saiu' | 'concluido' | 'cancelado';

export interface DadosAvisoPedido {
  cliente: string;
  numero: string;   // "0042"
  negocio: string;
  total: string;    // "R$ 69,00"
  entrega: 'retirada' | 'entrega';
  endereco: string | null; // endereço do negócio, para a retirada
  comida: boolean;  // lanchonete fala "preparando"; loja fala "separando"
}

/** Mensagem que o dono manda ao cliente conforme o andamento do pedido. */
export function mensagemAndamentoPedido(status: StatusPedido, d: DadosAvisoPedido): string {
  const nome = d.cliente.trim().split(/\s+/)[0] || 'tudo bem';
  const pedido = `pedido nº ${d.numero}`;
  switch (status) {
    case 'novo':
    case 'separando':
      return `Olá, ${nome}! Recebemos seu ${pedido} em ${d.negocio} (${d.total}) e já estamos ${d.comida ? 'preparando' : 'separando'}. Avisamos aqui quando estiver ${d.entrega === 'entrega' ? 'saindo para entrega' : 'pronto'}.`;
    case 'pronto':
      return d.entrega === 'entrega'
        ? `Olá, ${nome}! Seu ${pedido} está pronto e sai para entrega em instantes.`
        : `Olá, ${nome}! Seu ${pedido} está pronto para retirada${d.endereco ? ` em ${d.endereco}` : ''}. Te esperamos!`;
    case 'saiu':
      return `Olá, ${nome}! Seu ${pedido} saiu para entrega e chega em breve.`;
    case 'concluido':
      return `Obrigado pela preferência, ${nome}! Esperamos que goste. Quando quiser pedir de novo, é só chamar ${d.negocio}.`;
    case 'cancelado':
      return `Olá, ${nome}. Seu ${pedido} em ${d.negocio} foi cancelado. Se quiser, responda aqui que a gente te ajuda.`;
  }
}
