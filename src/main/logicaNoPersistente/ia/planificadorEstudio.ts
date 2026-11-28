import type { RouterModelos } from './routerModelos';
import { TAREAS_IA } from './tareas';
import { armarPedidoPlan } from './prompts';
import type { PlanEstudio, RecomendacionPlan } from './esquemas';

// Una sesión del plan, ya validada y lista para mostrar y editar antes de crearla.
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

// Un plan con muchas sesiones es una respuesta larga: se le da más tiempo que a una pregunta del chat.
const TIEMPO_MAXIMO_MS = 3 * 60_000;

export interface PedidoPlan {
  pedido: string;
  hasta?: Date;
  idMateria?: number; // la materia que eligió (si eligió una)
  material?: string; // los archivos elegidos con sus temas
  historial?: string; // cómo viene estudiando: con eso la IA elige los métodos y los recomienda
  agenda: string;
  materias: { id: number; nombre: string; estado: string }[];
  metodos: { id: number; nombre: string }[];
  ahora?: Date;
  signal?: AbortSignal;
}

const normalizar = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// Pide a la IA hasta 3 planes y deja solo lo que sirve: materias del usuario, métodos que existen,
// sesiones a partir de ahora y hasta la fecha límite. Nada se crea acá: el usuario elige y edita primero.
export class PlanificadorEstudio {
  constructor(private readonly router: Pick<RouterModelos, 'generar'>) {}

  async proponer(p: PedidoPlan): Promise<{ opciones: OpcionDePlan[]; recomendacion: RecomendacionPlan | null; proveedor: string }> {
    const ahora = p.ahora ?? new Date();
    if (p.materias.length === 0) throw new Error('Primero cargá tus materias: el plan se arma con ellas.');
    const materia = p.materias.find((m) => m.id === p.idMateria);
    const pedido = [
      p.pedido,
      materia ? `(Materia: ${materia.nombre}, id ${materia.id}. Todas las sesiones son de esta materia.)` : '',
      p.hasta ? `(Fecha límite: ${p.hasta.toLocaleDateString('es-AR')}.)` : '',
      `(Hoy es ${ahora.toLocaleDateString('es-AR')}.)`,
    ].filter(Boolean).join('\n');
    const r = await this.router.generar('plan', {
      sistema: TAREAS_IA.plan.sistema,
      usuario: armarPedidoPlan(
        pedido,
        p.agenda,
        p.materias.map((m) => `${m.id}: ${m.nombre} (${m.estado.replace('_', ' ')})`).join('\n'),
        p.metodos.map((m) => m.nombre).join('\n'),
        p.material,
        p.historial,
      ),
      timeoutMs: TIEMPO_MAXIMO_MS,
      esquema: TAREAS_IA.plan.esquema,
      esquemaJson: TAREAS_IA.plan.esquemaJson,
      signal: p.signal,
    });
    p.signal?.throwIfAborted();

    const materias = new Map(p.materias.map((m) => [m.id, m.nombre]));
    const metodos = new Map(p.metodos.map((m) => [normalizar(m.nombre), m.id]));
    const limite = p.hasta ? new Date(p.hasta.getFullYear(), p.hasta.getMonth(), p.hasta.getDate(), 23, 59) : null;

    const opciones = (r.dato as PlanEstudio).opciones
      .map((o) => ({
        titulo: o.titulo,
        enfoque: o.enfoque,
        sesiones: o.sesiones
          .map((s) => {
            const [a, m, d] = s.fecha.split('-').map(Number);
            const [h, mi] = s.hora.split(':').map(Number);
            const inicio = new Date(a, m - 1, d, h, mi);
            return { s, inicio };
          })
          .filter(({ s, inicio }) => materias.has(s.idMateria) && !Number.isNaN(inicio.getTime()) && inicio > ahora && (!limite || inicio <= limite))
          .sort((x, y) => x.inicio.getTime() - y.inicio.getTime())
          .map(({ s, inicio }) => ({
            idMateria: s.idMateria,
            materia: materias.get(s.idMateria)!,
            nombre: s.nombre,
            inicio: inicio.toISOString(),
            duracion: s.duracion,
            idsMetodos: [...new Set(s.metodos.map((n) => metodos.get(normalizar(n))).filter((id): id is number => id !== undefined))],
            objetivos: s.objetivos,
          })),
      }))
      .filter((o) => o.sesiones.length > 0);
    if (opciones.length === 0) throw new Error('La IA no pudo armar un plan con fechas válidas. Probá contando un poco más qué necesitás.');
    return { opciones, recomendacion: (r.dato as PlanEstudio).recomendacion ?? null, proveedor: r.proveedor };
  }
}

const MAX_TEMAS_POR_ARCHIVO = 15;
const MAX_INICIO = 400;
const MAX_MATERIAL = 12000;

// El material elegido, resumido para la IA: cada archivo con sus títulos (o, si no tiene, cómo empieza).
export function temasDelMaterial(documentos: { nombre: string; texto: string }[]): string {
  const partes = documentos.map(({ nombre, texto }) => {
    const titulos = texto.split('\n').filter((l) => /^#{1,3} /.test(l)).map((l) => l.replace(/^#+ /, '').trim()).slice(0, MAX_TEMAS_POR_ARCHIVO);
    const detalle = titulos.length
      ? `temas: ${titulos.join('; ')}`
      : texto.trim() ? `empieza así: ${texto.replace(/\s+/g, ' ').trim().slice(0, MAX_INICIO)}` : 'sin texto (se ve solo el nombre)';
    return `- ${nombre} — ${detalle}`;
  });
  return partes.join('\n').slice(0, MAX_MATERIAL);
}
