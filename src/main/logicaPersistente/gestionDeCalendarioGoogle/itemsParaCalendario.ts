import { Persistencia } from '../../persistencia/persistencia';
import { ItemCalendario } from './entidades';

// Cuánto se copia a Google: lo pasado reciente y lo que viene.
const DIAS_ATRAS = 30;
const DIAS_ADELANTE = 365;
const DURACION_EVENTO_MIN = 60; // los eventos de Syntra no tienen hora de fin

// Colores de Google Calendar: 11 rojo, 6 naranja, 9 azul, 2 verde, 5 amarillo.
const COLOR_EVENTO: Record<string, string> = { Parciales: '11', Exámenes: '11', Entregas: '6', Trabajos: '6', Clases: '2' };

const mas = (fecha: Date, minutos: number) => new Date(fecha.getTime() + minutos * 60_000);
const conHora = (dia: Date, horaMin: string) => {
  const [h, m] = horaMin.split(':').map(Number);
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m);
};
const lineas = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join('\n');
const PIE = 'Creado por Syntra. Los cambios se hacen en Syntra.';

// Lo que se copia al calendario de Google: eventos (propios y de proyectos), sesiones de estudio
// sin terminar, clases (se repiten cada semana) y metas con fecha límite.
// "AAAA-MM-DD" como fecha local (sin pasar por UTC, así no se corre un día).
const fechaDeTexto = (texto: string) => {
  const [a, m, d] = texto.split('-').map(Number);
  return new Date(a, m - 1, d);
};

export class ItemsParaCalendario {
  constructor(private readonly persistencia: Persistencia) {}

  // rango: para el Calendario de Syntra (un mes); sin rango, lo que se copia a Google.
  async ejecutar(idUsuario: number, ahora: Date = new Date(), rango?: { desde: Date; hasta: Date }): Promise<ItemCalendario[]> {
    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const desde = rango?.desde ?? new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - DIAS_ATRAS);
    const hasta = rango?.hasta ?? new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + DIAS_ADELANTE);

    const [eventos, sesiones, clases, metas, repasos] = await Promise.all([
      this.persistencia.ejecutar(
        `SELECT e.id, e.titulo, e.descripcion, e.lugar, e.fecha, e.categoria, e.prioridad, p.nombre AS proyecto,
                (SELECT c.tono FROM categorias c
                  WHERE c.nombre = e.categoria
                    AND ((e.id_proyecto IS NULL AND c.usuario_id = $1 AND c.id_proyecto IS NULL) OR c.id_proyecto = e.id_proyecto)
                  LIMIT 1) AS tono
           FROM eventos e LEFT JOIN proyectos p ON p.id_proyecto = e.id_proyecto
          WHERE (e.usuario_id = $1 OR e.id_proyecto IN (
                  SELECT id_proyecto FROM proyecto_miembros WHERE id_usuario = $1 AND fecha_baja IS NULL))
            AND e.fecha >= $2 AND e.fecha < $3`,
        [idUsuario, desde, hasta]
      ),
      this.persistencia.ejecutar(
        `SELECT s.id_sesion_estudio AS id, s.nombre, s.fecha_programada, s.duracion, m.nombre AS materia,
                (SELECT h.tono FROM horarios_cursado h WHERE h.usuario_id = $1 AND h.titulo = m.nombre AND h.tono IS NOT NULL LIMIT 1) AS tono,
                (SELECT string_agg(t.nombre, ', ') FROM sesion_estudio_metodo_estudio sm
                   JOIN tipo_metodo_estudio t ON t.id_tipo_metodo_estudio = sm.id_tipo_metodo_estudio
                  WHERE sm.id_sesion_estudio = s.id_sesion_estudio) AS metodos,
                (SELECT string_agg('- ' || o.descripcion, E'\\n' ORDER BY o.orden) FROM objetivo_sesion o
                  WHERE o.id_sesion_estudio = s.id_sesion_estudio) AS objetivos
           FROM sesion_estudio s JOIN materia m ON m.id_materia = s.id_materia
          WHERE s.id_usuario = $1 AND s.estado IN ('sin_empezar', 'en_curso')
            AND s.fecha_programada >= $2 AND s.fecha_programada < $3`,
        [idUsuario, desde, hasta]
      ),
      this.persistencia.ejecutar(
        // Solo clases de cuatrimestres con fechas que no terminaron hace más de un mes.
        // Las cargadas antes de los cuatrimestres (sin fechas) no se copian: se repetirían para siempre.
        `SELECT h.id, h.dia_semana, h.hora_inicio, h.hora_fin, h.titulo,
                COALESCE(h.tono, (SELECT o.tono FROM horarios_cursado o
                                   WHERE o.usuario_id = h.usuario_id AND o.titulo = h.titulo AND o.tono IS NOT NULL LIMIT 1)) AS tono,
                to_char(c.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio, to_char(c.fecha_fin, 'YYYY-MM-DD') AS fecha_fin,
                COALESCE((SELECT json_agg(json_build_object('desde', to_char(r.desde, 'YYYY-MM-DD'),
                                                            'hasta', to_char(r.hasta, 'YYYY-MM-DD')))
                            FROM cuatrimestre_receso r WHERE r.id_cuatrimestre = c.id_cuatrimestre), '[]') AS recesos
           FROM horarios_cursado h JOIN cuatrimestre c ON c.id_cuatrimestre = h.id_cuatrimestre
          WHERE h.usuario_id = $1 AND c.fecha_fin >= $2::date`,
        [idUsuario, desde]
      ),
      this.persistencia.ejecutar(
        `SELECT id_meta AS id, titulo, descripcion, fecha_limite FROM metas
          WHERE id_usuario = $1 AND NOT completada AND fecha_limite IS NOT NULL AND fecha_limite >= $2::date AND fecha_limite < $3::date`,
        [idUsuario, desde, hasta]
      ),
      // Material de estudio: los repasos programados (repetición espaciada de carpetas y archivos).
      this.persistencia.ejecutar(
        `SELECT r.id_nodo AS id, n.nombre, to_char(r.proxima_revision, 'YYYY-MM-DD') AS dia
           FROM repeticiones_material r JOIN nodos n ON n.id_nodo = r.id_nodo
          WHERE r.id_usuario = $1 AND NOT r.pausada AND r.proxima_revision >= $2::date AND r.proxima_revision < $3::date`,
        [idUsuario, desde, hasta]
      ),
    ]);

    const items: ItemCalendario[] = [];

    for (const e of eventos) {
      const inicio = new Date(e.fecha);
      items.push({
        grupo: 'eventos',
        categoria: e.categoria,
        prioridad: e.prioridad,
        tono: e.tono,
        nombreTono: e.categoria,
        clave: `ev${e.id}`,
        titulo: e.titulo,
        descripcion: lineas(
          `${e.categoria}${e.prioridad === 'importante' ? ' · importante' : ''}`,
          e.proyecto && `Proyecto: ${e.proyecto}`,
          e.descripcion,
          '',
          PIE
        ),
        lugar: e.lugar ?? undefined,
        inicio,
        fin: mas(inicio, DURACION_EVENTO_MIN),
        color: COLOR_EVENTO[e.categoria],
      });
    }

    for (const s of sesiones) {
      const inicio = new Date(s.fecha_programada);
      items.push({
        grupo: 'sesiones',
        tono: s.tono,
        nombreTono: s.materia,
        clave: `se${s.id}`,
        titulo: `Estudiar ${s.materia}: ${s.nombre}`,
        descripcion: lineas(
          'Sesión de estudio',
          s.metodos && `Métodos: ${s.metodos}`,
          s.objetivos && `Objetivos:\n${s.objetivos}`,
          '',
          PIE
        ),
        inicio,
        fin: mas(inicio, s.duracion),
        color: '9',
      });
    }

    // Clases: la primera es la del primer día de cursada; se repiten cada semana hasta el fin del cuatrimestre,
    // salvo los días de feriados y recesos.
    for (const c of clases) {
      const inicioCursada = fechaDeTexto(c.fecha_inicio);
      const finCursada = fechaDeTexto(c.fecha_fin);
      const dia = new Date(inicioCursada);
      dia.setDate(dia.getDate() + ((c.dia_semana - dia.getDay() + 7) % 7));
      if (dia > finCursada) continue;

      const excepciones: Date[] = [];
      for (const r of c.recesos as { desde: string; hasta: string }[]) {
        const fin = fechaDeTexto(r.hasta);
        for (const d = new Date(fechaDeTexto(r.desde)); d <= fin; d.setDate(d.getDate() + 1)) {
          if (d.getDay() === c.dia_semana && d >= dia) excepciones.push(conHora(new Date(d), c.hora_inicio));
        }
      }
      items.push({
        grupo: 'clases',
        tono: c.tono,
        nombreTono: c.titulo,
        clave: `cl${c.id}`,
        titulo: c.titulo,
        descripcion: lineas('Clase (horario de cursado)', '', PIE),
        inicio: conHora(dia, c.hora_inicio),
        fin: conHora(dia, c.hora_fin),
        semanal: true,
        hasta: new Date(finCursada.getFullYear(), finCursada.getMonth(), finCursada.getDate(), 23, 59, 59),
        excepciones,
        color: '2',
      });
    }

    for (const m of metas) {
      const dia = new Date(m.fecha_limite);
      items.push({
        grupo: 'metas',
        clave: `me${m.id}`,
        titulo: `Meta: ${m.titulo}`,
        descripcion: lineas('Vence hoy', m.descripcion, '', PIE),
        inicio: dia,
        fin: new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1),
        todoElDia: true,
        color: '5',
      });
    }

    for (const r of repasos) {
      const dia = fechaDeTexto(r.dia);
      items.push({
        grupo: 'material',
        clave: `rm${r.id}`,
        titulo: `Repasar: ${r.nombre}`,
        descripcion: lineas('Repaso de material (repetición espaciada)', '', PIE),
        inicio: dia,
        fin: new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1),
        todoElDia: true,
        color: '10',
      });
    }

    return items;
  }
}
