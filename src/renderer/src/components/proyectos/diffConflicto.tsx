import { Fragment, useEffect, useMemo, useState } from 'react';
import { diferencias, mezclar, type Eleccion, type Parte } from '../../utils/diferencias';

export interface Persona {
  nombre: string; // "Vos" o el nombre de quien guardó la otra versión
  fondo: string; // color del avatar
  texto: string;
}

interface Props {
  mio: string;
  suyo: string;
  yo: Persona;
  otro: Persona;
  onCambio: (resultado: string) => void;
}

type Vista = 'unificada' | 'dividida';
const ANTES_DE_PLEGAR = 8; // más líneas iguales seguidas que esto se pliegan
const BORDE = 3; // líneas que se dejan ver arriba y abajo de lo plegado

const iniciales = (nombre: string) =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

function Avatar({ persona }: { persona: Persona }) {
  return (
    <span className="diff__avatar" style={{ background: persona.fondo, color: persona.texto }} title={persona.nombre} aria-hidden="true">
      {iniciales(persona.nombre)}
    </span>
  );
}

// Comparar dos versiones como en GitHub: lo que cambió va del color del avatar de quien lo escribió y,
// en cada parte, se elige qué queda (lo mío, lo suyo o las dos). Vista en un solo archivo o en dos columnas.
export function DiffConflicto({ mio, suyo, yo, otro, onCambio }: Props) {
  const partes = useMemo(() => diferencias(mio, suyo), [mio, suyo]);
  const [elecciones, setElecciones] = useState<Record<number, Eleccion>>({});
  const [vista, setVista] = useState<Vista>('unificada');
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set());
  const cambios = partes.filter((p) => p.tipo === 'cambio').length;

  useEffect(() => {
    onCambio(mezclar(partes, elecciones));
  }, [partes, elecciones]);

  const elegirTodo = (eleccion: Eleccion) =>
    setElecciones(Object.fromEntries(partes.map((p, i) => [i, eleccion]).filter(([i]) => partes[i as number].tipo === 'cambio')));

  // Lo igual: si es largo, se pliega (se puede abrir).
  const iguales = (parte: Extract<Parte, { tipo: 'igual' }>, i: number, columnas: 1 | 2) => {
    const plegar = parte.lineas.length > ANTES_DE_PLEGAR && !abiertas.has(i);
    const filas = (lineas: string[]) =>
      lineas.map((l, k) => (
        <div key={k} className={`diff__fila diff__fila--igual${columnas === 2 ? ' diff__fila--doble' : ''}`}>
          <code>{l || ' '}</code>
          {columnas === 2 && <code>{l || ' '}</code>}
        </div>
      ));
    if (!plegar) return filas(parte.lineas);
    const ocultas = parte.lineas.length - BORDE * 2;
    return (
      <>
        {filas(parte.lineas.slice(0, BORDE))}
        <button type="button" className="diff__plegado" onClick={() => setAbiertas((a) => new Set(a).add(i))}>
          ⋯ {ocultas} líneas iguales (mostrar)
        </button>
        {filas(parte.lineas.slice(-BORDE))}
      </>
    );
  };

  const lineasDe = (lineas: string[], persona: Persona, descartada: boolean) =>
    lineas.map((l, k) => (
      <div
        key={k}
        className={`diff__fila diff__fila--cambio${descartada ? ' diff__fila--descartada' : ''}`}
        style={{ '--diff-color': persona.fondo } as React.CSSProperties}
      >
        {k === 0 ? <Avatar persona={persona} /> : <span className="diff__avatar diff__avatar--vacio" />}
        <code>{l || ' '}</code>
      </div>
    ));

  const botones = (i: number) => {
    const actual = elecciones[i] ?? 'mia';
    const opcion = (eleccion: Eleccion, texto: string) => (
      <button
        type="button"
        aria-pressed={actual === eleccion}
        className={`diff__eleccion${actual === eleccion ? ' diff__eleccion--activa' : ''}`}
        onClick={() => setElecciones((e) => ({ ...e, [i]: eleccion }))}
      >
        {texto}
      </button>
    );
    return (
      <div className="diff__elecciones" role="group" aria-label="Qué queda en esta parte">
        {opcion('mia', 'Dejar la mía')}
        {opcion('suya', `Dejar la de ${otro.nombre}`)}
        {opcion('ambas', 'Las dos')}
      </div>
    );
  };

  return (
    <div className="diff">
      <div className="diff__barra">
        <div className="diff__vistas" role="group" aria-label="Vista">
          <button type="button" aria-pressed={vista === 'unificada'} className={vista === 'unificada' ? 'diff__vista--activa' : ''} onClick={() => setVista('unificada')}>
            Un solo archivo
          </button>
          <button type="button" aria-pressed={vista === 'dividida'} className={vista === 'dividida' ? 'diff__vista--activa' : ''} onClick={() => setVista('dividida')}>
            Dos columnas
          </button>
        </div>
        <span className="diff__leyenda"><Avatar persona={yo} /> Tu versión</span>
        <span className="diff__leyenda"><Avatar persona={otro} /> Versión de {otro.nombre}</span>
        <span className="diff__cuenta">{cambios === 1 ? '1 diferencia' : `${cambios} diferencias`}</span>
        <div className="diff__todo">
          <button type="button" onClick={() => elegirTodo('mia')}>Todo lo mío</button>
          <button type="button" onClick={() => elegirTodo('suya')}>Todo lo de {otro.nombre}</button>
        </div>
      </div>

      <div className={`diff__cuerpo diff__cuerpo--${vista}`}>
        {vista === 'dividida' && (
          <div className="diff__fila diff__fila--doble diff__titulos">
            <span>Tu versión</span>
            <span>Versión de {otro.nombre}</span>
          </div>
        )}
        {partes.map((parte, i) => {
          if (parte.tipo === 'igual') return <Fragment key={i}>{iguales(parte, i, vista === 'dividida' ? 2 : 1)}</Fragment>;
          const actual = elecciones[i] ?? 'mia';
          return (
            <div key={i} className="diff__bloque">
              {botones(i)}
              {vista === 'unificada' ? (
                <>
                  {lineasDe(parte.mias, yo, actual === 'suya')}
                  {lineasDe(parte.suyas, otro, actual === 'mia')}
                </>
              ) : (
                <div className="diff__columnas">
                  <div>{parte.mias.length ? lineasDe(parte.mias, yo, actual === 'suya') : <p className="diff__nada">(no tiene estas líneas)</p>}</div>
                  <div>{parte.suyas.length ? lineasDe(parte.suyas, otro, actual === 'mia') : <p className="diff__nada">(no tiene estas líneas)</p>}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
