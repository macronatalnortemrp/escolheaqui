// Reduz a foto no próprio aparelho antes de enviar: uma foto de 8 MB vira umas 150 KB em WebP.
// Assim a página do cliente carrega rápido e o Storage gratuito dura muito.

export async function reduzirImagem(arquivo: File, ladoMaximo: number, qualidade = 0.82): Promise<Blob> {
  if (!arquivo.type.startsWith('image/')) throw new Error('NAO_E_IMAGEM');
  const bitmap = await createImageBitmap(arquivo).catch(() => { throw new Error('IMAGEM_INVALIDA'); });
  const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext('2d');
  if (!ctx) throw new Error('IMAGEM_INVALIDA');
  ctx.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/webp', qualidade));
  // Safari antigo não gera WebP: cai para JPEG
  if (blob && blob.type === 'image/webp') return blob;
  const jpeg = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
  if (!jpeg) throw new Error('IMAGEM_INVALIDA');
  return jpeg;
}
