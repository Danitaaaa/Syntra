// Cuando la IA necesita el texto de un PDF escaneado, el main se lo pide a la pantalla: acá se lee
// (de a un PDF por vez) y se muestra un cartel al costado con el avance.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IndicadorIA } from './indicadorIA';
import { usarSegundoPlano } from './segundoPlano';
import { leerPdfEscaneado, paginasComoImagenes } from '../../utils/leerEscaneado';

interface Lectura {
  conIA: boolean;
  nombre: string;
  pagina: number;
  total: number;
}

export function LectorEscaneados() {
  const { pila } = usarSegundoPlano();
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const cola = useRef(Promise.resolve());
  const cancelar = useRef(false);

  useEffect(() => window.api.onLeerEscaneado((pedido) => {
    cola.current = cola.current.then(async () => {
      cancelar.current = false;
      const conIA = pedido.modo === 'imagenes';
      setLectura({ conIA, nombre: pedido.nombre, pagina: 0, total: 0 });
      try {
        if (conIA) {
          // Con internet: solo se dibujan las páginas; las lee la IA en línea.
          const imagenes = await paginasComoImagenes(pedido.datos);
          await window.api.responderEscaneado({ id: pedido.id, resultado: { imagenes } });
          return;
        }
        const texto = await leerPdfEscaneado(
          pedido.datos,
          (pagina, total) => setLectura({ conIA, nombre: pedido.nombre, pagina, total }),
          () => cancelar.current,
        );
        await window.api.responderEscaneado({ id: pedido.id, resultado: { texto } });
      } catch (error) {
        const mensaje = error instanceof Error ? error.message : 'No se pudo leer el PDF escaneado.';
        await window.api.responderEscaneado({ id: pedido.id, resultado: { error: mensaje.slice(0, 500) } }).catch(() => {});
      } finally {
        setLectura(null);
      }
    });
  }), []);

  if (!lectura || !pila) return null;

  return createPortal(
    <section className="tarjeta-ia" role="status" aria-live="polite">
      <IndicadorIA
        mensaje={lectura.conIA ? 'Preparando el PDF escaneado para la IA' : 'Leyendo el PDF escaneado'}
        detalle={lectura.total ? `${lectura.nombre} · página ${lectura.pagina} de ${lectura.total}` : lectura.nombre}
      />
      <p className="tarjeta-ia__nota">Se hace una sola vez por archivo. Podés seguir usando Syntra mientras tanto.</p>
      {!lectura.conIA && (
        <button type="button" className="tarjeta-ia__boton tarjeta-ia__boton--secundario" onClick={() => { cancelar.current = true; }}>
          Cancelar
        </button>
      )}
    </section>,
    pila,
  );
}
