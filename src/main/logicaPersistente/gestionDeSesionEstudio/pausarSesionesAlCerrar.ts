import { Persistencia } from '../../persistencia/persistencia';
import { SEGUNDOS_RESTANTES_POMODORO } from './consultas';

// Al cerrar Syntra se pausan las sesiones en curso (como el botón Pausar): el tiempo con la app cerrada
// no cuenta como estudiado. Al volver, la sesión está pausada y se sigue con Reanudar.
export class PausarSesionesAlCerrar {
  constructor(private readonly persistencia: Persistencia) {}

  async ejecutar(): Promise<number> {
    const filas = await this.persistencia.ejecutar(
      `UPDATE sesion_estudio
          SET fecha_pausa = now(),
              fecha_ultimo_acceso = now(),
              pomodoro_restante_seg = CASE WHEN pomodoro_corriendo_desde IS NULL
                                           THEN pomodoro_restante_seg
                                           ELSE ${SEGUNDOS_RESTANTES_POMODORO}
                                      END,
              pomodoro_corriendo_desde = NULL
        WHERE estado = 'en_curso' AND fecha_pausa IS NULL
        RETURNING id_sesion_estudio`
    );
    return filas.length;
  }
}
