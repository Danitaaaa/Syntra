import type { RouterModelos } from './routerModelos';
import { TAREAS_IA } from './tareas';

// De a pocas páginas por pedido: así cada respuesta llega a tiempo.
const PAGINAS_POR_PEDIDO = 4;
const TIEMPO_MAXIMO_MS = 3 * 60_000;

// Pasa a texto las páginas de un PDF escaneado (JPEG en base64) con la IA en línea, en orden.
export async function transcribirPaginas(router: Pick<RouterModelos, 'generar'>, imagenes: string[]): Promise<string> {
  const partes: string[] = [];
  for (let i = 0; i < imagenes.length; i += PAGINAS_POR_PEDIDO) {
    const grupo = imagenes.slice(i, i + PAGINAS_POR_PEDIDO);
    const r = await router.generar('transcripcion', {
      sistema: TAREAS_IA.transcripcion.sistema,
      usuario: `Páginas ${i + 1} a ${i + grupo.length} de ${imagenes.length}. Pasalas a texto.`,
      esquema: TAREAS_IA.transcripcion.esquema,
      esquemaJson: TAREAS_IA.transcripcion.esquemaJson,
      imagenes: grupo,
      timeoutMs: TIEMPO_MAXIMO_MS,
    });
    partes.push((r.dato as { texto: string }).texto);
  }
  return partes.join('\n\n');
}
