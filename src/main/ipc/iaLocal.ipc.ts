import { ipcMain } from 'electron';
import { z } from 'zod';
import type { PreguntaIALocal } from '../logicaNoPersistente/ia/preguntaIALocal';

const respuestaSchema = z.object({ id: z.string().uuid(), usar: z.boolean() });

// La pantalla contesta si usa la IA local esta vez (la IA en línea no pudo y la local está apagada).
export function registerPreguntaIALocalIpc(pregunta: PreguntaIALocal): void {
  ipcMain.handle('ia:respuestaLocal', (_e, datos: unknown) => {
    const { id, usar } = respuestaSchema.parse(datos);
    pregunta.responder(id, usar);
  });
}
