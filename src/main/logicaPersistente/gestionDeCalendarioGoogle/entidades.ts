// A qué grupo pertenece: en Google cada grupo tiene su propio calendario ("Syntra · Eventos", "Syntra · Clases"…).
export type GrupoCalendario = 'eventos' | 'clases' | 'sesiones' | 'material' | 'metas';

export const GRUPOS_CALENDARIO: GrupoCalendario[] = ['eventos', 'clases', 'sesiones', 'material', 'metas'];

// Algo de Syntra que se copia a los calendarios de Syntra en Google.
export interface ItemCalendario {
  grupo: GrupoCalendario;
  categoria?: string; // eventos: la categoría (Parciales, Entregas…)
  prioridad?: string; // eventos: leve, media o importante
  // Su color en Syntra: el tono de la paleta (0-5) de la categoría (eventos) o de la materia (clases y sesiones).
  // Sin tono elegido, sale del nombre (nombreTono), igual que en la pantalla.
  tono?: number | null;
  nombreTono?: string;
  // Identifica el elemento en Google: tipo + id ("ev12", "se40", "cl3", "me7").
  clave: string;
  titulo: string;
  descripcion: string;
  lugar?: string;
  inicio: Date;
  fin: Date;
  todoElDia?: boolean; // metas: solo la fecha
  semanal?: boolean; // clases: se repiten cada semana
  hasta?: Date; // clases: última fecha en que se repiten (fin del cuatrimestre)
  excepciones?: Date[]; // clases: inicio de las que no se dan (feriados y recesos)
  color?: string; // colorId de Google Calendar (1 a 11)
}

// Un evento o una sesión de Syntra que se cambió desde Google (lo que hay ahora en Google).
export interface CambioDeGoogle {
  clave: string; // "ev12", "se40"
  titulo: string;
  inicio: Date;
  fin: Date;
  lugar: string | null;
}

// Un cambio de Google que ya se pasó a Syntra (para avisarlo en la pantalla).
export interface CambioTraido {
  clave: string;
  titulo: string;
  antes: string; // ISO
  ahora: string; // ISO
}

// Lo que el Calendario de Syntra muestra además de los eventos: clases, sesiones, repasos de material y metas.
export interface ItemAgenda {
  clave: string; // "cl3-2026-11-24", "se40", "rm12", "me7"
  grupo: Exclude<GrupoCalendario, 'eventos'>;
  id: number; // id del horario, la sesión, la carpeta o archivo, o la meta
  titulo: string;
  inicio: string; // ISO, o AAAA-MM-DD si es de todo el día
  fin: string;
  todoElDia: boolean;
}
