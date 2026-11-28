import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Un PDF escaneado (fotos de apuntes, tablas) no tiene texto. La pantalla dibuja las páginas (ahí están pdf.js
// y el canvas): con internet, la IA en línea las lee como imágenes (lee bien tablas y letra a mano); sin internet,
// o si falla, las lee tesseract.js en la pantalla. El texto queda guardado en la carpeta de la app por el contenido
// del archivo: la próxima vez que se use el mismo PDF no se vuelve a leer.
const TIEMPO_MAXIMO_MS = 15 * 60_000;

export type ModoLectura = 'imagenes' | 'texto';
export type PedirLectura = (pedido: { id: string; nombre: string; datos: Uint8Array; modo: ModoLectura }) => void;
export type ResultadoLectura = { texto: string } | { imagenes: string[] } | { error: string };

export class LectorEscaneados {
  private readonly pendientes = new Map<string, { resolver: (r: ResultadoLectura) => void; rechazar: (error: Error) => void }>();

  constructor(
    private readonly carpeta: string,
    private readonly pedir: PedirLectura,
    // Pasa a texto las páginas con la IA en línea. Sin internet no se usa.
    private readonly transcribir: (imagenes: string[]) => Promise<string>,
    private readonly hayInternet: () => boolean,
  ) {}

  // Se guarda aparte lo que leyó la IA y lo que leyó tesseract: con internet se prefiere lo de la IA.
  private archivoCache(datos: Buffer, origen: 'ia' | 'ocr'): string {
    const huella = crypto.createHash('sha256').update(datos).digest('hex');
    return path.join(this.carpeta, `${huella}.${origen}.txt`);
  }

  private async leerCache(archivo: string): Promise<string | null> {
    try {
      return await fs.promises.readFile(archivo, 'utf8');
    } catch {
      return null;
    }
  }

  private async guardarCache(archivo: string, texto: string): Promise<void> {
    if (!texto.trim()) return;
    await fs.promises.mkdir(this.carpeta, { recursive: true });
    await fs.promises.writeFile(archivo, texto, 'utf8');
  }

  async leer(datos: Buffer, nombre: string): Promise<string> {
    const cacheIA = this.archivoCache(datos, 'ia');
    const cacheOcr = this.archivoCache(datos, 'ocr');
    const deIA = await this.leerCache(cacheIA);
    if (deIA) return deIA;
    if (this.hayInternet()) {
      try {
        const r = await this.pedirALaPantalla(datos, nombre, 'imagenes');
        // Sin imágenes: el PDF es muy largo para la IA, lo lee tesseract.
        if ('imagenes' in r && r.imagenes.length) {
          const texto = await this.transcribir(r.imagenes);
          if (texto.trim()) {
            await this.guardarCache(cacheIA, texto);
            return texto;
          }
        }
      } catch (error) {
        console.error('[escaneados] La IA en línea no pudo leer el PDF; se lee sin internet:', error);
      }
    }
    const deOcr = await this.leerCache(cacheOcr);
    if (deOcr) return deOcr;
    const r = await this.pedirALaPantalla(datos, nombre, 'texto');
    const texto = 'texto' in r ? r.texto : '';
    await this.guardarCache(cacheOcr, texto);
    return texto;
  }

  private pedirALaPantalla(datos: Buffer, nombre: string, modo: ModoLectura): Promise<ResultadoLectura> {
    const id = crypto.randomUUID();
    return new Promise<ResultadoLectura>((resolver, rechazar) => {
      const tiempo = setTimeout(() => {
        this.pendientes.delete(id);
        rechazar(new Error('Se tardó demasiado en leer el PDF escaneado.'));
      }, TIEMPO_MAXIMO_MS);
      this.pendientes.set(id, {
        resolver: (r) => { clearTimeout(tiempo); resolver(r); },
        rechazar: (e) => { clearTimeout(tiempo); rechazar(e); },
      });
      try {
        this.pedir({ id, nombre, datos: new Uint8Array(datos), modo });
      } catch (error) {
        this.responder(id, { error: (error as Error).message });
      }
    });
  }

  // La pantalla terminó (o no pudo).
  responder(id: string, resultado: ResultadoLectura): void {
    const pendiente = this.pendientes.get(id);
    if (!pendiente) return;
    this.pendientes.delete(id);
    if ('error' in resultado) pendiente.rechazar(new Error(resultado.error));
    else pendiente.resolver(resultado);
  }
}
