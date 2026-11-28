import { Persistencia } from '../../persistencia/persistencia';
import { CargaDelDia } from './entidades';

// Lo estudiado de verdad en el día, sume las veces que se abrió y cerró Syntra: de cada sesión cuenta solo
// la parte que cae en el día (de inicio a fin, o hasta ahora si sigue en curso), menos las pausas,
// incluida la que está corriendo. Al cerrar Syntra las sesiones en curso se pausan: ese tiempo no cuenta.
const MINUTOS_ESTUDIADOS = `GREATEST(0,
  EXTRACT(EPOCH FROM (LEAST(COALESCE(s.fecha_fin, now()), $3) - GREATEST(s.fecha_inicio, $2)))
  - s.segundos_pausados
  - COALESCE(EXTRACT(EPOCH FROM (now() - s.fecha_pausa)), 0)) / 60`;

// Sesiones programadas para el día (de `desde` a `hasta`, en la hora de la compu) y cuánto se estudió en él.
export class ObtenerCargaDelDia {
  constructor(private readonly persistencia: Persistencia) {}

  async ejecutar(usuarioId: number, desde: Date, hasta: Date): Promise<CargaDelDia> {
    const [fila] = await this.persistencia.ejecutar(
      `SELECT COUNT(*) FILTER (WHERE s.fecha_programada >= $2 AND s.fecha_programada < $3)::int AS sesiones,
              COALESCE(SUM(s.duracion) FILTER (WHERE s.fecha_programada >= $2 AND s.fecha_programada < $3), 0)::int AS minutos_planificados,
              COALESCE(ROUND(SUM(${MINUTOS_ESTUDIADOS}) FILTER (
                WHERE s.fecha_inicio IS NOT NULL AND s.fecha_inicio < $3 AND COALESCE(s.fecha_fin, now()) > $2
              )), 0)::int AS minutos_estudiados
         FROM sesion_estudio s
        WHERE s.id_usuario = $1
          AND ((s.fecha_programada >= $2 AND s.fecha_programada < $3)
               OR (s.fecha_inicio < $3 AND COALESCE(s.fecha_fin, now()) > $2))`,
      [usuarioId, desde, hasta]
    );
    return {
      sesiones: fila?.sesiones ?? 0,
      minutosPlanificados: fila?.minutos_planificados ?? 0,
      minutosEstudiados: fila?.minutos_estudiados ?? 0,
    };
  }
}
