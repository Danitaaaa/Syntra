import { Persistencia } from '../../persistencia/persistencia';

const DIAS = 60; // cuánto historial se mira

// El historial de estudio de los últimos 60 días, en texto, para que la IA recomiende métodos:
// sesiones por método, resultados de flashcards y cuestionarios, material generado y materias en curso.
export class HistorialDeEstudio {
  constructor(private readonly persistencia: Persistencia) {}

  async ejecutar(idUsuario: number): Promise<string> {
    const [sesiones, mazos, cuestionarios, material, materias] = await Promise.all([
      this.persistencia.ejecutar(
        `SELECT COALESCE(t.nombre, 'sin método') AS metodo, count(DISTINCT s.id_sesion_estudio)::int AS total,
                count(DISTINCT s.id_sesion_estudio) FILTER (WHERE s.estado = 'completada')::int AS completadas,
                count(DISTINCT s.id_sesion_estudio) FILTER (WHERE s.estado = 'atrasada')::int AS atrasadas,
                round(avg(s.duracion))::int AS minutos
           FROM sesion_estudio s
           LEFT JOIN sesion_estudio_metodo_estudio sm ON sm.id_sesion_estudio = s.id_sesion_estudio
           LEFT JOIN tipo_metodo_estudio t ON t.id_tipo_metodo_estudio = sm.id_tipo_metodo_estudio
          WHERE s.id_usuario = $1 AND COALESCE(s.fecha_programada, s.fecha_creacion) >= now() - make_interval(days => $2)
          GROUP BY 1 ORDER BY 2 DESC`,
        [idUsuario, DIAS]
      ),
      this.persistencia.ejecutar(
        `SELECT d.nombre, count(*)::int AS repasos,
                count(*) FILTER (WHERE r.dificultad = 'facil')::int AS faciles,
                count(*) FILTER (WHERE r.dificultad = 'intermedio')::int AS intermedias,
                count(*) FILTER (WHERE r.dificultad = 'dificil')::int AS dificiles
           FROM flashcard_revisiones r
           JOIN flashcards f ON f.id_flashcard = r.id_flashcard
           JOIN decks d ON d.id_deck = f.id_deck
          WHERE d.id_usuario = $1 AND r.revisado_en >= now() - make_interval(days => $2)
          GROUP BY d.nombre ORDER BY 2 DESC LIMIT 10`,
        [idUsuario, DIAS]
      ),
      this.persistencia.ejecutar(
        `SELECT m.titulo, count(*)::int AS intentos,
                round(100 * avg(i.correctas::numeric / NULLIF(i.total, 0)))::int AS porcentaje,
                (array_agg(i.temas_a_reforzar ORDER BY i.fecha DESC))[1] AS temas
           FROM intentos_cuestionario i
           JOIN materiales_ia m ON m.id_material_ia = i.id_material_ia
          WHERE i.id_usuario = $1 AND i.fecha >= now() - make_interval(days => $2)
          GROUP BY m.titulo ORDER BY 2 DESC LIMIT 10`,
        [idUsuario, DIAS]
      ),
      this.persistencia.ejecutar(
        `SELECT tipo, count(*)::int AS cantidad FROM materiales_ia WHERE id_usuario = $1 GROUP BY tipo`,
        [idUsuario]
      ),
      this.persistencia.ejecutar(
        `SELECT m.nombre FROM materia m JOIN formacion f ON f.id_formacion = m.id_formacion
          WHERE f.id_usuario = $1 AND m.estado = 'cursando' ORDER BY m.nombre LIMIT 12`,
        [idUsuario]
      ),
    ]);

    const nombreTipo: Record<string, string> = { resumen: 'resúmenes', cuestionario: 'cuestionarios', mapaMental: 'mapas mentales' };
    const temas = (t: unknown) => (Array.isArray(t) && t.length ? ` (temas a reforzar: ${t.slice(0, 4).join(', ')})` : '');
    const partes = [
      `Últimos ${DIAS} días.`,
      'Sesiones de estudio por método:',
      ...(sesiones.length
        ? sesiones.map((s) => `- ${s.metodo}: ${s.total} sesiones (${s.completadas} completadas, ${s.atrasadas} atrasadas), unos ${s.minutos ?? 0} min cada una`)
        : ['- ninguna']),
      'Flashcards repasadas por mazo:',
      ...(mazos.length
        ? mazos.map((m) => `- ${m.nombre}: ${m.repasos} repasos (fácil ${m.faciles}, intermedio ${m.intermedias}, difícil ${m.dificiles})`)
        : ['- ninguna']),
      'Cuestionarios resueltos:',
      ...(cuestionarios.length
        ? cuestionarios.map((c) => `- ${c.titulo}: ${c.intentos} intentos, ${c.porcentaje ?? 0}% de respuestas correctas${temas(c.temas)}`)
        : ['- ninguno']),
      `Material generado: ${material.length ? material.map((m) => `${m.cantidad} ${nombreTipo[m.tipo] ?? m.tipo}`).join(', ') : 'nada todavía'}.`,
      `Materias que cursa: ${materias.length ? materias.map((m) => m.nombre).join(', ') : 'sin datos'}.`,
    ];
    return partes.join('\n');
  }
}
