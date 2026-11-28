import { z } from 'zod';

export const registrarRevisionSchema = z.object({
    usuarioId: z.number().int().positive(),
    flashcardId: z.number().int().positive(),
    dificultad: z.enum(['dificil', 'intermedio', 'facil']),
});

export type RegistrarRevisionDTO = z.infer<typeof registrarRevisionSchema>;

export const guardarRepeticionMaterialSchema = z.object({
    usuarioId: z.number().int().positive(),
    nodoId: z.number().int().positive(),
    intervaloDias: z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(14)]),
    // El primer repaso: el día que elige el usuario. Sin fecha, dentro del intervalo.
    proximaRevision: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha no es válida.').optional(),
});

export type GuardarRepeticionMaterialDTO = z.infer<typeof guardarRepeticionMaterialSchema>;

// "AAAA-MM-DD": el día que elige el usuario para el próximo repaso (hoy o después).
const fechaRepaso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha no es válida.');

export const pausarRepasoSchema = z.object({
    usuarioId: z.number().int().positive(),
    tipo: z.enum(['material', 'mazo']),
    id: z.number().int().positive(), // id del nodo o del mazo
    pausado: z.boolean(),
    // Al volver a repasar: desde qué día. Sin fecha, desde hoy.
    proximaRevision: fechaRepaso.optional(),
    // Mazos, al volver a repasar: hasta cuándo (por ejemplo, el recuperatorio). Sin fecha, sin límite.
    hasta: fechaRepaso.nullable().optional(),
});

export type PausarRepasoDTO = z.infer<typeof pausarRepasoSchema>;

export const marcarMaterialRepasadoSchema = z.object({
    usuarioId: z.number().int().positive(),
    nodoId: z.number().int().positive(),
});

export type MarcarMaterialRepasadoDTO = z.infer<typeof marcarMaterialRepasadoSchema>;

// Hasta cuándo se repasa un mazo (el día del parcial). null: sin límite.
export const fijarLimiteMazoSchema = z.object({
    usuarioId: z.number().int().positive(),
    deckId: z.number().int().positive(),
    hasta: fechaRepaso.nullable(),
});

export type FijarLimiteMazoDTO = z.infer<typeof fijarLimiteMazoSchema>;
