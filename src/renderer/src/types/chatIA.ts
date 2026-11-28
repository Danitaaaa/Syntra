// Chat con IA: tipos que comparten la pantalla y window.api (ver src/preload/apis/ia.ts).

export type RolMensajeIA = 'usuario' | 'ia';

export interface ConversacionIA {
  idConversacion: number;
  idUsuario: number;
  titulo: string;
  fechaCreacion: string;
  fechaActualizacion: string;
}

export interface MensajeIA {
  idMensaje: number;
  idConversacion: number;
  rol: RolMensajeIA;
  texto: string;
  proveedor: string | null; // gptMini | gemma (o los de antes); null en los del usuario
  imagenes: string[]; // las que adjuntó el usuario (JPEG en base64)
  fecha: string;
}

export interface ConversacionConMensajes {
  conversacion: ConversacionIA;
  mensajes: MensajeIA[];
}

export type RespuestaEnviarChat =
  | { ok: true; conversacion: ConversacionIA; mensajes: [MensajeIA, MensajeIA] }
  | { ok: false; cancelado: true };

// Texto de un archivo adjunto (PDF, Word o texto) que ya leyó el main.
export interface DocumentoChat {
  nombre: string;
  texto: string;
}

export interface LecturaAdjuntos {
  documentos: DocumentoChat[];
  avisos: string[];
}

// Qué datos de la agenda puede ver la IA (espejo de DATOS_AGENDA del main).
export const DATOS_AGENDA = [
  { dato: 'clases', nombre: 'Clases' },
  { dato: 'eventos', nombre: 'Eventos (parciales, entregas)' },
  { dato: 'sesiones', nombre: 'Sesiones de estudio' },
  { dato: 'estudiado', nombre: 'Lo que estudiaste' },
  { dato: 'tareas', nombre: 'Tareas' },
  { dato: 'metas', nombre: 'Metas' },
  { dato: 'flashcards', nombre: 'Flashcards pendientes' },
  { dato: 'temas', nombre: 'Temas a reforzar' },
  { dato: 'material', nombre: 'Archivos de Material' },
  { dato: 'materias', nombre: 'Materias y su estado' },
] as const;
export type DatoAgenda = (typeof DATOS_AGENDA)[number]['dato'];

// Planificador: lo que propone la IA (todavía no se creó nada).
export interface SesionDelPlan {
  idMateria: number;
  materia: string;
  nombre: string;
  inicio: string; // ISO
  duracion: number;
  idsMetodos: number[];
  objetivos: string[];
}

export interface OpcionDePlan {
  titulo: string;
  enfoque: string;
  sesiones: SesionDelPlan[];
}

// Lo que la IA ve en tu historial y qué métodos te recomienda (cada uno se puede generar desde el plan).
export type MetodoRecomendable = 'flashcards' | 'cuestionario' | 'resumen' | 'mapaMental' | 'repeticion' | 'pomodoro';
export interface RecomendacionPlan {
  lectura: string;
  metodos: { metodo: MetodoRecomendable; porque: string }[];
}

export type RespuestaPlan =
  | { ok: true; opciones: OpcionDePlan[]; recomendacion: RecomendacionPlan | null; proveedor: string }
  | { ok: false; cancelado: true };

export interface ChatIAApi {
  // Sin idConversacion empieza una conversación nueva. Se corta con cancelar(trabajoId).
  enviarMensajeChat(datos: {
    trabajoId: string;
    idConversacion?: number | null;
    texto: string;
    conAgenda?: boolean; // la IA ve la agenda y el material del usuario (por defecto, sí)
    datosAgenda?: DatoAgenda[]; // cuáles (por defecto, todos)
    imagenes?: string[];
    documentos?: DocumentoChat[];
  }): Promise<RespuestaEnviarChat>;
  // Abre el diálogo para elegir archivos (o una carpeta) de la compu. null si se cancela.
  adjuntarArchivosChat(datos: { carpeta: boolean }): Promise<LecturaAdjuntos | null>;
  // Un archivo de Material ("Buscar en Syntra").
  adjuntarMaterialChat(datos: { idArchivo: number }): Promise<DocumentoChat>;
  // El texto de la agenda que se le manda a la IA, con los datos elegidos.
  verAgendaChat(datos: { datosAgenda: DatoAgenda[] }): Promise<string>;
  // Hasta 3 planes de sesiones. Se corta con cancelar(trabajoId).
  proponerPlanEstudio(datos: {
    trabajoId: string; pedido: string; hasta?: string; idMateria?: number; idsArchivos: number[]; datosAgenda: DatoAgenda[];
  }): Promise<RespuestaPlan>;
  // Los archivos de las carpetas asociadas a la materia (para proponerlos como material del plan).
  archivosDeMateriaPlan(datos: { idMateria: number }): Promise<number[]>;
  // El plan creado queda como una conversación en el historial del chat.
  guardarPlanEnHistorial(datos: { titulo: string; pedido: string; plan: string; proveedor: string }): Promise<{ conversacion: ConversacionIA }>;
  listarConversacionesIA(): Promise<ConversacionIA[]>;
  obtenerConversacionIA(datos: { idConversacion: number }): Promise<ConversacionConMensajes>;
  renombrarConversacionIA(datos: { idConversacion: number; titulo: string }): Promise<ConversacionIA>;
  eliminarConversacionIA(datos: { idConversacion: number }): Promise<boolean>;
}
