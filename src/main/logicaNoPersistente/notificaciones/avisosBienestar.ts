import type { CargaDelDia } from '../../logicaPersistente/gestionDeBienestar/entidades';
import type { CrearNotificacionDTO } from '../../logicaPersistente/gestionDeNotificaciones/dto';

// Cuándo Syntra recomienda bajar el ritmo. Solo avisa: no bloquea ni cambia nada.
export const MUCHAS_SESIONES = 4;
export const MUCHOS_MINUTOS_PLANIFICADOS = 6 * 60;
export const MUCHOS_MINUTOS_ESTUDIADOS = 6 * 60; // primer aviso: tomar un descanso
export const DEMASIADOS_MINUTOS_ESTUDIADOS = 8 * 60; // segundo aviso: cortar por hoy
export const MINUTOS_EN_LA_APP = 8 * 60; // con Syntra abierta en el día

const dosCifras = (n: number) => String(n).padStart(2, '0');
const diaDe = (d: Date) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
const horas = (minutos: number) => {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

// Al crear sesiones: si con las nuevas el día suma más de 6 u 8 horas planificadas, se recomienda repartir.
// Solo recomienda: la sesión se puede crear igual.
export function avisoAlPlanificar(minutosDelDia: number, dia: string): string | null {
  if (minutosDelDia > DEMASIADOS_MINUTOS_ESTUDIADOS) {
    return `El ${dia} quedarías con ${horas(minutosDelDia)} de estudio planificadas: es más de 8 horas. ` +
      'Te recomendamos pasar alguna sesión a otro día para descansar.';
  }
  if (minutosDelDia > MUCHOS_MINUTOS_PLANIFICADOS) {
    return `El ${dia} quedarías con ${horas(minutosDelDia)} de estudio planificadas: es más de 6 horas. ` +
      'Te recomendamos no sumar más ese día.';
  }
  return null;
}

// Cada aviso sale una sola vez por día (la clave lleva la fecha).
export function avisosBienestar(usuarioId: number, carga: CargaDelDia, ahora: Date): CrearNotificacionDTO[] {
  const dia = diaDe(ahora);
  const avisos: CrearNotificacionDTO[] = [];

  if (carga.sesiones >= MUCHAS_SESIONES || carga.minutosPlanificados > MUCHOS_MINUTOS_PLANIFICADOS) {
    avisos.push({
      usuarioId,
      tipo: 'sesion',
      titulo: 'Hoy planificaste mucho',
      mensaje: `Tenés ${carga.sesiones} ${carga.sesiones === 1 ? 'sesión' : 'sesiones'} (${horas(carga.minutosPlanificados)}). ` +
        'Te recomendamos no sumar más y pasar alguna a otro día para descansar.',
      clave: `bienestar:planificado:${dia}`,
    });
  }

  // Lo estudiado es de todo el día, aunque Syntra se haya abierto y cerrado varias veces.
  if (carga.minutosEstudiados >= DEMASIADOS_MINUTOS_ESTUDIADOS) {
    avisos.push({
      usuarioId,
      tipo: 'sesion',
      titulo: 'Por hoy ya está',
      mensaje: `Hoy ya estudiaste ${horas(carga.minutosEstudiados)}. Te recomendamos cortar por hoy: dormir bien también es estudiar.`,
      clave: `bienestar:estudiado8:${dia}`,
    });
  } else if (carga.minutosEstudiados >= MUCHOS_MINUTOS_ESTUDIADOS) {
    avisos.push({
      usuarioId,
      tipo: 'sesion',
      titulo: 'Tomate un descanso',
      mensaje: `Hoy ya estudiaste ${horas(carga.minutosEstudiados)}. Descansar también ayuda a recordar mejor.`,
      clave: `bienestar:estudiado:${dia}`,
    });
  }

  // Ocho horas con Syntra abierta en el día (aunque se haya cerrado y abierto): descansar de la pantalla.
  if ((carga.minutosEnLaApp ?? 0) >= MINUTOS_EN_LA_APP) {
    avisos.push({
      usuarioId,
      tipo: 'sesion',
      titulo: 'Llevás 8 horas en Syntra',
      mensaje: 'Hoy ya pasaste 8 horas con Syntra abierta. Tomate un descanso de la pantalla: caminá, tomá agua, mirá lejos.',
      clave: `bienestar:app8:${dia}`,
    });
  }
  return avisos;
}
