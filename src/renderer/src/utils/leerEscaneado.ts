// PDF escaneados (fotos de apuntes, tablas): cada página se dibuja en un canvas con pdf.js.
// Con internet, las páginas van como imágenes a la IA en línea (paginasComoImagenes); sin internet,
// tesseract.js las pasa a texto acá (leerPdfEscaneado). El idioma (español) se baja una sola vez y queda guardado.
import { createWorker } from 'tesseract.js';
import { pdfjs } from 'react-pdf';
import type { PDFPageProxy } from 'pdfjs-dist';
import workerTesseract from 'tesseract.js/dist/worker.min.js?url';
import coreTesseract from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

// Más páginas tardaría demasiado (cada una lleva unos segundos).
export const MAX_PAGINAS_ESCANEADAS = 40;
const ANCHO_OBJETIVO = 2000; // px: con menos, tesseract confunde letras chicas

// Para la IA en línea: más páginas tardaría y gastaría de más (esos PDF los lee tesseract).
export const MAX_PAGINAS_IA = 24;
const ANCHO_IA = 1500;
const CALIDAD_JPEG = 0.8;

async function dibujar(pagina: PDFPageProxy, ancho: number, maxEscala: number) {
  const base = pagina.getViewport({ scale: 1 });
  const viewport = pagina.getViewport({ scale: Math.min(maxEscala, ancho / base.width) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const contexto = canvas.getContext('2d');
  if (!contexto) throw new Error('No se pudo preparar la imagen del PDF.');
  contexto.fillStyle = '#ffffff'; // fondo blanco: el JPEG no tiene transparencia
  contexto.fillRect(0, 0, canvas.width, canvas.height);
  await pagina.render({ canvas, canvasContext: contexto, viewport }).promise;
  return canvas;
}

// Las páginas en JPEG (base64, sin "data:..."). Si el PDF tiene demasiadas, no devuelve ninguna.
export async function paginasComoImagenes(datos: Uint8Array): Promise<string[]> {
  const pdf = await pdfjs.getDocument({ data: datos }).promise;
  try {
    if (pdf.numPages > MAX_PAGINAS_IA) return [];
    const imagenes: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const pagina = await pdf.getPage(n);
      const canvas = await dibujar(pagina, ANCHO_IA, 3);
      imagenes.push(canvas.toDataURL('image/jpeg', CALIDAD_JPEG).replace(/^data:[^,]+,/, ''));
      pagina.cleanup();
    }
    return imagenes;
  } finally {
    await pdf.destroy();
  }
}

export async function leerPdfEscaneado(
  datos: Uint8Array,
  alAvanzar: (pagina: number, total: number) => void,
  cancelado: () => boolean,
): Promise<string> {
  const pdf = await pdfjs.getDocument({ data: datos }).promise;
  const ocr = await createWorker('spa', 1, {
    workerPath: workerTesseract,
    corePath: coreTesseract,
    workerBlobURL: false,
  });
  try {
    const total = Math.min(pdf.numPages, MAX_PAGINAS_ESCANEADAS);
    const paginas: string[] = [];
    for (let n = 1; n <= total; n++) {
      if (cancelado()) throw new Error('Se canceló la lectura del PDF escaneado.');
      alAvanzar(n, total);
      const pagina = await pdf.getPage(n);
      const canvas = await dibujar(pagina, ANCHO_OBJETIVO, 4);
      const { data } = await ocr.recognize(canvas);
      paginas.push(data.text);
      pagina.cleanup();
    }
    return paginas.join('\n\n');
  } finally {
    await ocr.terminate();
    await pdf.destroy();
  }
}
