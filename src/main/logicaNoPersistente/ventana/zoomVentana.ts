import fs from 'node:fs';
import path from 'node:path';
import type { WebContents } from 'electron';

// Tamaños posibles, como en los navegadores.
const NIVELES = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

// Ctrl + agranda, Ctrl - achica y Ctrl 0 vuelve al tamaño normal. El tamaño elegido se recuerda al cerrar Syntra.
export function activarZoom(web: WebContents, carpeta: string): void {
  const archivo = path.join(carpeta, 'zoom.json');
  let nivel = 1;
  try {
    const guardado = Number(JSON.parse(fs.readFileSync(archivo, 'utf8')).nivel);
    if (NIVELES.includes(guardado)) nivel = guardado;
  } catch {
    // Primera vez: tamaño normal.
  }

  const aplicar = () => web.setZoomFactor(nivel);
  web.on('did-finish-load', aplicar);

  const cambiar = (nuevo: number) => {
    nivel = nuevo;
    aplicar();
    try {
      fs.writeFileSync(archivo, JSON.stringify({ nivel }));
    } catch (error) {
      console.error('[Zoom] No se pudo guardar el tamaño:', error);
    }
  };

  web.on('before-input-event', (evento, tecla) => {
    if (tecla.type !== 'keyDown' || !(tecla.control || tecla.meta) || tecla.alt) return;
    const i = NIVELES.indexOf(nivel);
    // "+" y "=" (en algunos teclados el + necesita Shift), y los del teclado numérico.
    if (tecla.key === '+' || tecla.key === '=' || tecla.code === 'NumpadAdd') cambiar(NIVELES[Math.min(i + 1, NIVELES.length - 1)]);
    else if (tecla.key === '-' || tecla.code === 'NumpadSubtract') cambiar(NIVELES[Math.max(i - 1, 0)]);
    else if (tecla.key === '0' || tecla.code === 'Numpad0') cambiar(1);
    else return;
    evento.preventDefault();
  });
}
