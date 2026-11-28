import { z } from 'zod';

const id = z.number().int().positive('El usuario no es válido.');

export const usuarioBienestarSchema = z.object({ usuarioId: id });
export type UsuarioBienestarDTO = z.infer<typeof usuarioBienestarSchema>;

export const cambiarBienestarSchema = z.object({ usuarioId: id, activo: z.boolean() });
export type CambiarBienestarDTO = z.infer<typeof cambiarBienestarSchema>;

// Las sesiones que se van a crear (fecha y minutos), para avisar si algún día pasa de 6 u 8 horas planificadas.
export const avisoAlPlanificarSchema = z.object({
  usuarioId: id,
  sesiones: z.array(z.object({ fecha: z.coerce.date(), duracion: z.number().int().min(1).max(720) })).min(1).max(30),
});
export type AvisoAlPlanificarDTO = z.infer<typeof avisoAlPlanificarSchema>;
