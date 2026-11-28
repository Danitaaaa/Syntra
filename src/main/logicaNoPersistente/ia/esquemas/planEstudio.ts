import { z } from 'zod';

// Planificador de estudio: la IA propone de 1 a 3 planes distintos; cada uno es una lista de sesiones de estudio.
// La materia va por id (de la lista que se le pasa) y los métodos por nombre: después se validan contra la base.
export const sesionPropuestaSchema = z.object({
  idMateria: z.number().int().positive(),
  nombre: z.string().trim().min(1).max(100),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Fecha inválida (AAAA-MM-DD).' }),
  hora: z.string().regex(/^\d{2}:\d{2}$/, { error: 'Hora inválida (HH:MM).' }),
  duracion: z.number().int().min(15).max(240),
  metodos: z.array(z.string().trim().max(50)).max(4),
  objetivos: z.array(z.string().trim().min(1).max(300)).max(6),
});

// Métodos que la IA puede recomendar según el historial: cada uno se puede generar o usar desde el plan.
export const METODOS_RECOMENDABLES = ['flashcards', 'cuestionario', 'resumen', 'mapaMental', 'repeticion', 'pomodoro'] as const;

export const recomendacionPlanSchema = z.object({
  lectura: z.string().trim().min(1).max(600), // qué se ve en su historial, en dos o tres oraciones
  metodos: z
    .array(z.object({ metodo: z.enum(METODOS_RECOMENDABLES), porque: z.string().trim().min(1).max(300) }))
    .min(1)
    .max(3),
});

export const planEstudioSchema = z.object({
  recomendacion: recomendacionPlanSchema,
  opciones: z
    .array(
      z.object({
        titulo: z.string().trim().min(1).max(80),
        enfoque: z.string().trim().min(1).max(400),
        sesiones: z.array(sesionPropuestaSchema).min(1).max(15),
      }),
    )
    .min(1, { error: 'La IA no propuso ningún plan.' })
    .max(3),
});

export type SesionPropuesta = z.infer<typeof sesionPropuestaSchema>;
export type PlanEstudio = z.infer<typeof planEstudioSchema>;
export type RecomendacionPlan = z.infer<typeof recomendacionPlanSchema>;
