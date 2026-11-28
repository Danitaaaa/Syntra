import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// Cuánto tiempo pasó cada usuario hoy con Syntra abierta (con la sesión iniciada), sumando todas las veces
// que la abrió y la cerró. Se guarda en un archivo para que no se pierda al cerrar.
// Entre una medición y la siguiente se suma como mucho un minuto y medio: el tiempo con Syntra cerrada
// o la compu suspendida no cuenta.
const SALTO_MAXIMO_MS = 90_000;

interface Registro {
  dia: string;
  minutos: number;
  ultimo: number; // última medición (ms)
}

const dosCifras = (n: number) => String(n).padStart(2, '0');
const diaDe = (d: Date) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

export class UsoDeLaApp {
  constructor(private readonly archivo: string) {}

  // Suma lo que pasó desde la medición anterior y devuelve los minutos de hoy.
  medir(usuarioId: number, ahora: Date): number {
    const todos = this.leer();
    const dia = diaDe(ahora);
    const anterior = todos[usuarioId];
    const base = anterior && anterior.dia === dia ? anterior : { dia, minutos: 0, ultimo: ahora.getTime() };
    const pasado = Math.min(Math.max(ahora.getTime() - base.ultimo, 0), SALTO_MAXIMO_MS);
    const actual = { dia, minutos: base.minutos + pasado / 60_000, ultimo: ahora.getTime() };
    todos[usuarioId] = actual;
    try {
      writeFileSync(this.archivo, JSON.stringify(todos));
    } catch (error) {
      console.error('[bienestar] No se pudo guardar el tiempo en la app:', error);
    }
    return Math.floor(actual.minutos);
  }

  private leer(): Record<number, Registro> {
    try {
      return existsSync(this.archivo) ? JSON.parse(readFileSync(this.archivo, 'utf8')) : {};
    } catch {
      return {};
    }
  }
}
