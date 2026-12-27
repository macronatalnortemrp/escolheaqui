// Desenho do QR code como um caminho SVG (uma faixa por sequência de módulos). A biblioteca só é baixada quando precisa.
export interface MatrizQr { n: number; d: string }

export async function matrizDoQr(texto: string): Promise<MatrizQr> {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x)) continue;
      let l = 1;
      while (x + l < n && qr.isDark(y, x + l)) l++;
      d += `M${x} ${y}h${l}v1h-${l}z`;
      x += l;
    }
  }
  return { n, d };
}
