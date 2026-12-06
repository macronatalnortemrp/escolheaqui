// Pix "copia e cola" estático (BR Code) com valor, gerado no navegador.
// Segue o padrão EMV do Banco Central: cada campo é ID (2 dígitos) + tamanho (2 dígitos) + valor,
// e o código termina com um CRC16 (CCITT-FALSE) de todo o texto.

function campo(id: string, valor: string): string {
  return id + String(valor.length).padStart(2, '0') + valor;
}

/** CRC16/CCITT-FALSE: polinômio 0x1021, valor inicial 0xFFFF */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Remove acentos e limita o tamanho (o padrão aceita só caracteres simples nesses campos) */
function limpar(texto: string, max: number): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, max);
}

export interface DadosPix {
  chave: string;
  nome: string;        // nome de quem recebe, até 25 letras
  cidade: string;      // até 15 letras
  valorCentavos?: number;
  identificador?: string; // ex.: número do pedido, só letras e números, até 25
}

export function pixCopiaECola({ chave, nome, cidade, valorCentavos, identificador }: DadosPix): string {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave.trim());
  const txid = identificador ? identificador.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***' : '***';
  let payload =
    campo('00', '01') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    (valorCentavos ? campo('54', (valorCentavos / 100).toFixed(2)) : '') +
    campo('58', 'BR') +
    campo('59', limpar(nome, 25)) +
    campo('60', limpar(cidade, 15)) +
    campo('62', campo('05', txid)) +
    '6304';
  payload += crc16(payload);
  return payload;
}
