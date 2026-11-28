import { ipcMain } from 'electron';
import { z } from 'zod';
import type { LectorEscaneados } from '../logicaNoPersistente/ia/lectorEscaneados';

const respuestaSchema = z.object({
  id: z.string().uuid(),
  resultado: z.union([
    z.object({ texto: z.string().max(5_000_000) }),
    // Páginas en JPEG (base64, sin "data:...") para la IA en línea.
    z.object({ imagenes: z.array(z.string().max(6_000_000).regex(/^[A-Za-z0-9+/=]+$/)).max(24) }),
    z.object({ error: z.string().max(500) }),
  ]),
});

// La pantalla devuelve lo que se le pidió de un PDF escaneado: el texto, las páginas como imágenes o por qué no pudo.
export function registerEscaneadosIpc(lector: LectorEscaneados): void {
  ipcMain.handle('escaneados:respuesta', (_e, datos: unknown) => {
    const { id, resultado } = respuestaSchema.parse(datos);
    lector.responder(id, resultado);
  });
}
