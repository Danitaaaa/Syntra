// Comparar dos textos línea por línea (como el diff de GitHub) y armar el resultado eligiendo,
// en cada parte que cambió, la versión mía, la de la otra persona o las dos.

export type Parte =
  | { tipo: 'igual'; lineas: string[] }
  | { tipo: 'cambio'; mias: string[]; suyas: string[] };

export type Eleccion = 'mia' | 'suya' | 'ambas';

// Por encima de esto (líneas distintas × líneas distintas) no se busca el detalle: todo es un solo cambio.
const MAXIMO_COMPARACION = 4_000_000;

export function diferencias(mio: string, suyo: string): Parte[] {
  const A = mio.split('\n');
  const B = suyo.split('\n');

  // Lo igual del principio y del final no hace falta compararlo.
  let inicio = 0;
  while (inicio < A.length && inicio < B.length && A[inicio] === B[inicio]) inicio++;
  let finA = A.length;
  let finB = B.length;
  while (finA > inicio && finB > inicio && A[finA - 1] === B[finB - 1]) {
    finA--;
    finB--;
  }
  const a = A.slice(inicio, finA);
  const b = B.slice(inicio, finB);

  const partes: Parte[] = [];
  const igual = (lineas: string[]) => {
    if (!lineas.length) return;
    const ultima = partes[partes.length - 1];
    if (ultima?.tipo === 'igual') ultima.lineas.push(...lineas);
    else partes.push({ tipo: 'igual', lineas: [...lineas] });
  };
  const cambio = (mias: string[], suyas: string[]) => {
    if (!mias.length && !suyas.length) return;
    const ultima = partes[partes.length - 1];
    if (ultima?.tipo === 'cambio') {
      ultima.mias.push(...mias);
      ultima.suyas.push(...suyas);
    } else partes.push({ tipo: 'cambio', mias: [...mias], suyas: [...suyas] });
  };

  igual(A.slice(0, inicio));
  if (a.length * b.length > MAXIMO_COMPARACION) {
    cambio(a, b);
  } else {
    // Subsecuencia común más larga: largo[i][j] = cuántas líneas en común hay desde a[i] y b[j].
    const largo = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        largo[i][j] = a[i] === b[j] ? largo[i + 1][j + 1] + 1 : Math.max(largo[i + 1][j], largo[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        igual([a[i]]);
        i++;
        j++;
      } else if (j < b.length && (i === a.length || largo[i][j + 1] >= largo[i + 1][j])) {
        cambio([], [b[j]]);
        j++;
      } else {
        cambio([a[i]], []);
        i++;
      }
    }
  }
  igual(A.slice(finA));
  return partes;
}

// El texto final: lo igual queda, y en cada cambio lo elegido (sin elegir, lo mío).
export function mezclar(partes: Parte[], elecciones: Record<number, Eleccion>): string {
  const lineas: string[] = [];
  partes.forEach((parte, i) => {
    if (parte.tipo === 'igual') return void lineas.push(...parte.lineas);
    const eleccion = elecciones[i] ?? 'mia';
    if (eleccion !== 'suya') lineas.push(...parte.mias);
    if (eleccion !== 'mia') lineas.push(...parte.suyas);
  });
  return lineas.join('\n');
}
