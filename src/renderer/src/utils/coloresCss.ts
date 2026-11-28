import { claseTono } from './tonos';

// Pasa "rgb(…)" o "color(srgb …)" (lo que devuelve el navegador) a "#rrggbb".
function aHex(valor: string): string | null {
  const num = valor.match(/[\d.]+/g)?.map(Number);
  if (!num || num.length < 3) return null;
  const canales = valor.startsWith('color(') ? num.slice(0, 3).map((n) => n * 255) : num.slice(0, 3);
  return `#${canales.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`;
}

// El color real (en #rrggbb) de un valor CSS con variables de la paleta, como lo pinta la pantalla.
export function colorCss(valor: string, clase = ''): string {
  const prueba = document.createElement('span');
  prueba.className = clase;
  prueba.style.color = valor;
  prueba.style.display = 'none';
  document.body.appendChild(prueba);
  const color = aHex(getComputedStyle(prueba).color) ?? '';
  prueba.remove();
  return color;
}

// El color de un tono de la paleta (0-5), el mismo de las materias y las categorías.
export const colorDeTono = (tono: number) => colorCss('var(--tono-fuerte)', claseTono(tono));
