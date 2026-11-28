import { ObtenerCargaDelDia } from '../logicaPersistente/gestionDeBienestar/cargaDelDia';
import { CambiarBienestar, ObtenerBienestar } from '../logicaPersistente/gestionDeBienestar/preferenciaBienestar';
import { CargaDelDia } from '../logicaPersistente/gestionDeBienestar/entidades';
import { AvisoAlPlanificarDTO, CambiarBienestarDTO } from '../logicaPersistente/gestionDeBienestar/dto';
import { avisoAlPlanificar } from '../logicaNoPersistente/notificaciones/avisosBienestar';
import type { UsoDeLaApp } from '../logicaNoPersistente/notificaciones/usoDeLaApp';

// Punto de entrada al módulo de bienestar. Solo da datos: los avisos los arma el vigía de notificaciones.
export class Bienestar {
  constructor(
    private readonly obtenerCarga: ObtenerCargaDelDia,
    private readonly obtenerPreferencia: ObtenerBienestar,
    private readonly cambiarPreferencia: CambiarBienestar,
    private readonly usoDeLaApp?: UsoDeLaApp
  ) {}

  async activo(usuarioId: number): Promise<boolean> {
    return this.obtenerPreferencia.ejecutar({ usuarioId });
  }
  async cambiar(datos: CambiarBienestarDTO): Promise<boolean> {
    return this.cambiarPreferencia.ejecutar(datos);
  }
  // Antes de crear sesiones: suma lo planificado de cada día con lo nuevo y, si pasa de 6 u 8 horas, devuelve la recomendación.
  async avisoAlPlanificar(datos: AvisoAlPlanificarDTO): Promise<string[]> {
    if (!(await this.activo(datos.usuarioId))) return [];
    const porDia = new Map<string, { fecha: Date; minutos: number }>();
    for (const s of datos.sesiones) {
      const clave = s.fecha.toDateString();
      const actual = porDia.get(clave) ?? { fecha: s.fecha, minutos: 0 };
      porDia.set(clave, { ...actual, minutos: actual.minutos + s.duracion });
    }
    const avisos: string[] = [];
    for (const { fecha, minutos } of porDia.values()) {
      const desde = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
      const hasta = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + 1);
      const carga = await this.obtenerCarga.ejecutar(datos.usuarioId, desde, hasta);
      const dia = desde.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'numeric' });
      const aviso = avisoAlPlanificar(carga.minutosPlanificados + minutos, dia);
      if (aviso) avisos.push(aviso);
    }
    return avisos;
  }

  // Carga del día de `ahora` (de 00:00 a 24:00 en la hora de la compu). null si el usuario desactivó los avisos.
  async cargaDeHoy(usuarioId: number, ahora: Date): Promise<CargaDelDia | null> {
    if (!(await this.activo(usuarioId))) return null;
    const desde = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const hasta = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
    const carga = await this.obtenerCarga.ejecutar(usuarioId, desde, hasta);
    return { ...carga, minutosEnLaApp: this.usoDeLaApp?.medir(usuarioId, ahora) };
  }
}
