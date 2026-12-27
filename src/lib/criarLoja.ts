// Cria um negócio completo a partir do arquivo de loja pronta (/plataforma, só admin).
// Se alguma parte falhar no meio, desfaz tudo: não sobra negócio pela metade nem foto perdida no Storage.
import { linhasDaLoja, type LojaPronta } from './importar.ts';
import { erroAmigavel } from './painel.ts';
import { supabase } from './supabase.ts';

export interface LojaCriada { negocio_id: string; convite: string }

function paraBlob(dataUrl: string): Blob {
  const [cabeca, dados] = dataUrl.split(',');
  const bin = atob(dados);
  return new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: cabeca.slice(5, cabeca.indexOf(';')) });
}

const FALHOU = 'Não foi possível montar a loja. Nada foi criado: confira a internet e tente de novo.';

export async function criarLoja(loja: LojaPronta, aoAndar: (texto: string) => void): Promise<LojaCriada> {
  aoAndar('Criando o negócio…');
  const { data, error } = await supabase.rpc('criar_negocio', { p_nome: loja.nome, p_slug: loja.slug, p_whatsapp: loja.whatsapp, p_segmento: loja.segmento });
  if (error) throw new Error(erroAmigavel(error.message));
  const criada = data as LojaCriada;
  const id = criada.negocio_id;
  const midia = supabase.storage.from('midia');
  const enviadas: string[] = [];

  const conferir = async (acao: PromiseLike<{ error: unknown }>) => { const r = await acao; if (r.error) throw r.error; };
  const gravar = (tabela: string, linhas: object[]) => (linhas.length ? conferir(supabase.from(tabela).insert(linhas)) : Promise.resolve());
  const enviar = async (dataUrl: string, nome: string) => {
    const blob = paraBlob(dataUrl);
    const caminho = `${id}/${nome}-${Date.now()}.${blob.type === 'image/jpeg' ? 'jpg' : blob.type.slice(6)}`;
    await conferir(midia.upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false }));
    enviadas.push(caminho);
    return midia.getPublicUrl(caminho).data.publicUrl;
  };

  try {
    const linhas = linhasDaLoja(loja, id);
    // Os itens-modelo do segmento dão lugar aos da loja
    await conferir(supabase.from('itens').delete().eq('negocio_id', id));
    await conferir(supabase.from('categorias').delete().eq('negocio_id', id));
    if (Object.keys(loja.negocio).length) await conferir(supabase.from('negocios').update(loja.negocio).eq('id', id));

    const { cores, logo, capa, textura, ...textos } = loja.aparencia;
    const total = linhas.fotos.length + [logo, capa, textura].filter(Boolean).length;
    const andar = () => { if (total) aoAndar(`Enviando as fotos: ${Math.min(enviadas.length + 1, total)} de ${total}…`); };
    const daMarca = async (img: string | null, nome: string) => { if (!img) return null; andar(); return enviar(img, nome); };
    const logo_url = await daMarca(logo, 'logo');
    const capa_url = await daMarca(capa, 'capa');
    const textura_url = await daMarca(textura, 'textura');
    await gravar('identidades', [{ negocio_id: id, ...cores, ...textos, logo_url, capa_url, textura_url }]);

    await gravar('categorias', linhas.categorias);
    await gravar('itens', linhas.itens);
    await gravar('variacoes', linhas.variacoes);
    await gravar('grupos_opcoes', linhas.grupos);
    await gravar('opcoes', linhas.opcoes);
    await gravar('profissionais', linhas.profissionais);
    await gravar('expedientes', linhas.expedientes);
    const fotos = [];
    for (const f of linhas.fotos) {
      andar();
      fotos.push({ negocio_id: id, item_id: f.item_id, ordem: f.ordem, url: await enviar(f.imagem, `produtos/${f.item_id}-${f.ordem}`) });
    }
    await gravar('fotos', fotos);
    return criada;
  } catch {
    aoAndar('Desfazendo…');
    if (enviadas.length) await midia.remove(enviadas).catch(() => null);
    const { error: sobrou } = await supabase.from('negocios').delete().eq('id', id);
    throw new Error(sobrou ? `A montagem parou no meio e ${loja.nome} ficou incompleta na lista. Desative-a e tente de novo com outro link.` : FALHOU);
  }
}
