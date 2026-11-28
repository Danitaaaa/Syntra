import type { GrupoCalendario, ItemCalendario } from '../../logicaPersistente/gestionDeCalendarioGoogle/entidades';

// Los colores que se ven en el Calendario de Syntra (salen de la paleta elegida, por eso los manda la pantalla).
// Eventos: el tono de su categoría. Clases y sesiones: el de su materia. Repasos y metas: el de su grupo.
export interface ColoresSyntra {
  tonos: string[]; // los 6 tonos de la paleta (0-5), como en Horarios y en las categorías
  material: string;
  metas: string;
}

// El tono automático: sale del nombre y es siempre el mismo (igual que tonoDeMateria en la pantalla).
export function tonoAutomatico(nombre: string): number {
  let hash = 0;
  for (const c of nombre.toLowerCase()) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return hash % 6;
}

// Google Calendar tiene 11 colores fijos para los eventos (colorId "1" a "11"), como se ven hoy en Google.
const COLORES_GOOGLE: [string, string][] = [
  ['1', '#7986cb'], ['2', '#33b679'], ['3', '#8e24aa'], ['4', '#e67c73'], ['5', '#f6bf26'], ['6', '#f4511e'],
  ['7', '#039be5'], ['8', '#616161'], ['9', '#3f51b5'], ['10', '#0b8043'], ['11', '#d50000'],
];

// Tono (0-360), saturación y luminosidad (0-1).
function hsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

// El color de Google más parecido: sobre todo el mismo tono (rojo, verde, azul…), después lo claro u oscuro.
// Los grises van al gris de Google.
export function colorGoogleMasParecido(hex: string): string {
  const [h, s, l] = hsl(hex);
  if (s < 0.12) return '8';
  let mejor = '1';
  let menor = Infinity;
  for (const [id, color] of COLORES_GOOGLE) {
    if (id === '8') continue;
    const [h2, s2, l2] = hsl(color);
    const dh = Math.min(Math.abs(h - h2), 360 - Math.abs(h - h2)) / 180;
    const d = 6 * dh ** 2 + (l - l2) ** 2 + 0.3 * (s - s2) ** 2;
    if (d < menor) {
      menor = d;
      mejor = id;
    }
  }
  return mejor;
}

const hexDeColor = new Map(COLORES_GOOGLE);
export const hexColorGoogle = (id: string) => hexDeColor.get(id) ?? COLORES_GOOGLE[0][1];

// El color de Syntra de un elemento.
function colorSyntra(item: ItemCalendario, colores: ColoresSyntra): string {
  if (item.grupo === 'material') return colores.material;
  if (item.grupo === 'metas') return colores.metas;
  const tono = item.tono ?? tonoAutomatico(item.nombreTono ?? item.titulo);
  return colores.tonos[tono] ?? colores.tonos[0];
}

// Cada elemento lleva en Google el color que tiene en Syntra. Sin colores (la pantalla todavía no los mandó), quedan los de siempre.
export function colorearComoSyntra(items: ItemCalendario[], colores: ColoresSyntra | null): ItemCalendario[] {
  if (!colores) return items;
  return items.map((item) => ({ ...item, color: colorGoogleMasParecido(colorSyntra(item, colores)) }));
}

// El color de cada calendario "Syntra · …": el que más se repite entre sus elementos. Así casi ningún evento
// muestra la rayita del color del calendario (Google la pone cuando el evento tiene otro color).
export function colorDeCadaCalendario(items: ItemCalendario[]): Partial<Record<GrupoCalendario, string>> {
  const cuenta = new Map<GrupoCalendario, Map<string, number>>();
  for (const item of items) {
    if (!item.color) continue;
    const porColor = cuenta.get(item.grupo) ?? new Map<string, number>();
    porColor.set(item.color, (porColor.get(item.color) ?? 0) + 1);
    cuenta.set(item.grupo, porColor);
  }
  const resultado: Partial<Record<GrupoCalendario, string>> = {};
  for (const [grupo, porColor] of cuenta) {
    resultado[grupo] = hexColorGoogle([...porColor].sort((a, b) => b[1] - a[1])[0][0]);
  }
  return resultado;
}
