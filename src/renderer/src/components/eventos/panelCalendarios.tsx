import { useEffect, useRef, useState } from 'react';
import type { Categoria } from '../../types/categorias';
import type { CalendarioVisible } from '../../types/calendarioGoogle';
import type { GrupoAgenda } from '../../types/eventos';
import { TONOS, claseTono, tonoDeMateria } from '../../utils/tonos';

export interface ItemCategoria {
  nombre: string;
  registro?: Categoria;
  editable: boolean;
}

export interface GrupoCategorias {
  clave: string;
  titulo: string | null; // null: las propias; con título: las de un proyecto
  items: ItemCategoria[];
}

// Lo que se oculta se guarda con estas claves: "cat:Parciales", "capa:clases", "g:<id del calendario>", "gmail".
export const claveCategoria = (nombre: string) => `cat:${nombre}`;
export const claveCapa = (capa: 'eventos' | GrupoAgenda) => `capa:${capa}`;
export const claveGoogle = (idCalendario: string) => `g:${idCalendario}`;
export const CLAVE_GMAIL = 'gmail';

export const CAPAS: { capa: GrupoAgenda; nombre: string }[] = [
  { capa: 'sesiones', nombre: 'Sesiones de estudio' },
  { capa: 'material', nombre: 'Material de estudio' },
  { capa: 'metas', nombre: 'Metas' },
];

interface Props {
  modoProyecto: boolean;
  grupos: GrupoCategorias[];
  ocultas: Set<string>;
  alternar: (clave: string) => void;
  mostrar: (claves: string[], visibles: boolean) => void;
  // Grupos plegados ("syntra", "google") y grupos de proyecto desplegados ("p3"): arrancan al revés.
  plegados: Set<string>;
  alternarPlegado: (clave: string) => void;
  puedeGestionar: boolean;
  onCrear: (nombre: string) => Promise<void>;
  onRenombrar: (id: number, nombre: string) => Promise<void>;
  onColor: (id: number, tono: number | null) => Promise<void>;
  onEliminar: (categoria: Categoria) => Promise<void>;
  error: string | null;
  calendariosGoogle: CalendarioVisible[];
  ocultarRepetidos: boolean;
  setOcultarRepetidos: (valor: boolean) => void;
}

// Menú "⋯": se cierra al elegir una opción o al tocar afuera.
function MenuPuntos({ etiqueta, opciones }: { etiqueta: string; opciones: { texto: string; accion: () => void; peligro?: boolean }[] }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto]);
  return (
    <div className="cal-menu" ref={ref}>
      <button type="button" className="cal-menu-boton" aria-label={etiqueta} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        ⋯
      </button>
      {abierto && (
        <div className="cal-menu-lista" role="menu">
          {opciones.map((o) => (
            <button
              key={o.texto}
              type="button"
              role="menuitem"
              className={`cal-menu-opcion${o.peligro ? ' cal-menu-opcion--peligro' : ''}`}
              onClick={() => {
                setAbierto(false);
                o.accion();
              }}
            >
              {o.texto}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Fila({ clave, nombre, ocultas, alternar, punto, estilo, children }: {
  clave: string;
  nombre: React.ReactNode;
  ocultas: Set<string>;
  alternar: (clave: string) => void;
  punto?: string; // clase del punto de color
  estilo?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <div className="cal-fila">
      <label className="cal-fila-etiqueta">
        <input type="checkbox" checked={!ocultas.has(clave)} onChange={() => alternar(clave)} />
        <span className={`cal-punto ${punto ?? ''}`} style={estilo} />
        <span className="cal-fila-nombre">{nombre}</span>
      </label>
      {children}
    </div>
  );
}

function Grupo({ titulo, abierto, onAlternar, menu, children }: {
  titulo: string;
  abierto: boolean;
  onAlternar: () => void;
  menu?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="cal-grupo">
      <div className="cal-grupo-cabecera">
        <button type="button" className="cal-grupo-titulo" aria-expanded={abierto} onClick={onAlternar}>
          <span className={`cal-chevron${abierto ? ' cal-chevron--abierto' : ''}`}>›</span>
          {titulo}
        </button>
        {menu}
      </div>
      {abierto && <div className="cal-grupo-cuerpo">{children}</div>}
    </div>
  );
}

// Panel lateral del Calendario: qué se ve de Syntra (eventos por categoría, clases, sesiones, repasos, metas)
// y de Google (cada calendario elegido y lo que agrega Gmail).
export function PanelCalendarios(p: Props): JSX.Element {
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [nueva, setNueva] = useState('');
  const [eligiendoColor, setEligiendoColor] = useState<number | null>(null);

  const propias = p.grupos[0]?.items ?? [];
  const deProyectos = p.grupos.slice(1);
  const clavesCategorias = p.grupos.flatMap((g) => g.items.map((i) => claveCategoria(i.nombre)));
  const clavesSyntra = [claveCapa('eventos'), ...clavesCategorias, ...(p.modoProyecto ? [] : CAPAS.map((c) => claveCapa(c.capa)))];
  const clavesGoogle = [...p.calendariosGoogle.map((c) => claveGoogle(c.id)), CLAVE_GMAIL];

  async function guardarRenombre(id: number) {
    const nombre = editandoNombre.trim();
    setEditandoId(null);
    if (nombre) await p.onRenombrar(id, nombre);
  }

  async function crear() {
    const nombre = nueva.trim();
    if (!nombre) return;
    await p.onCrear(nombre);
    setNueva('');
  }

  const filaCategoria = (item: ItemCategoria) => {
    const cat = item.registro;
    return (
      <div key={`${cat?.idProyecto ?? 'p'}:${item.nombre}`}>
      <Fila
        clave={claveCategoria(item.nombre)}
        ocultas={p.ocultas}
        alternar={p.alternar}
        punto={claseTono(cat?.tono ?? tonoDeMateria(item.nombre, []))}
        nombre={
          cat && editandoId === cat.id ? (
            <input
              autoFocus
              className="eventos-input-inline"
              value={editandoNombre}
              onChange={(e) => setEditandoNombre(e.target.value)}
              onClick={(e) => e.preventDefault()}
              onBlur={() => void guardarRenombre(cat.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void guardarRenombre(cat.id);
                if (e.key === 'Escape') setEditandoId(null);
              }}
            />
          ) : (
            item.nombre
          )
        }
      >
        {cat && item.editable && editandoId !== cat.id && (
          <MenuPuntos
            etiqueta={`Opciones de ${item.nombre}`}
            opciones={[
              { texto: 'Editar', accion: () => { setEditandoId(cat.id); setEditandoNombre(cat.nombre); } },
              { texto: 'Color', accion: () => setEligiendoColor(eligiendoColor === cat.id ? null : cat.id) },
              { texto: 'Eliminar', accion: () => void p.onEliminar(cat), peligro: true },
            ]}
          />
        )}
      </Fila>
      {cat && eligiendoColor === cat.id && (
        <div className="cal-colores" role="radiogroup" aria-label={`Color de ${item.nombre}`}>
          {TONOS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={cat.tono === t.id}
              aria-label={t.nombre}
              title={t.nombre}
              className={`tono-opcion ${claseTono(t.id)}${cat.tono === t.id ? ' tono-opcion--activa' : ''}`}
              onClick={() => { setEligiendoColor(null); void p.onColor(cat.id, t.id); }}
            />
          ))}
          <button type="button" className="cal-colores-auto" onClick={() => { setEligiendoColor(null); void p.onColor(cat.id, null); }}>
            Automático
          </button>
        </div>
      )}
      </div>
    );
  };

  return (
    <div className="cal-panel">
      <Grupo
        titulo="Syntra"
        abierto={!p.plegados.has('syntra')}
        onAlternar={() => p.alternarPlegado('syntra')}
        menu={
          <MenuPuntos
            etiqueta="Opciones de Syntra"
            opciones={[
              { texto: 'Mostrar todo', accion: () => p.mostrar(clavesSyntra, true) },
              { texto: 'Ocultar todo', accion: () => p.mostrar(clavesSyntra, false) },
            ]}
          />
        }
      >
        <Fila clave={claveCapa('eventos')} nombre="Eventos" ocultas={p.ocultas} alternar={p.alternar} punto="cal-punto--eventos" />
        <div className="cal-subgrupo">
          {propias.map(filaCategoria)}
          {p.puedeGestionar && (
            <div className="eventos-nueva-categoria">
              <input
                className="eventos-input-inline"
                placeholder="Nueva categoría..." aria-label="Nueva categoría"
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void crear()}
              />
              <button className="eventos-boton-nav" onClick={() => void crear()} aria-label="Agregar categoría">Aceptar</button>
            </div>
          )}
          {p.error && <div className="eventos-error">{p.error}</div>}
          {deProyectos.map((g) => (
            <Grupo key={g.clave} titulo={`${g.titulo} (${g.items.length})`}
              abierto={p.plegados.has(g.clave)} onAlternar={() => p.alternarPlegado(g.clave)}>
              {g.items.map(filaCategoria)}
            </Grupo>
          ))}
        </div>
        {!p.modoProyecto && CAPAS.map((c) => (
          <Fila key={c.capa} clave={claveCapa(c.capa)} nombre={c.nombre} ocultas={p.ocultas} alternar={p.alternar} punto={`cal-punto--${c.capa}`} />
        ))}
      </Grupo>

      {!p.modoProyecto && (
        <Grupo
          titulo="Google"
          abierto={!p.plegados.has('google')}
          onAlternar={() => p.alternarPlegado('google')}
          menu={
            <MenuPuntos
              etiqueta="Opciones de Google"
              opciones={[
                { texto: 'Mostrar todo', accion: () => p.mostrar(clavesGoogle, true) },
                { texto: 'Ocultar todo', accion: () => p.mostrar(clavesGoogle, false) },
                {
                  texto: p.ocultarRepetidos ? '✓ Ocultar repetidos' : 'Ocultar repetidos',
                  accion: () => p.setOcultarRepetidos(!p.ocultarRepetidos),
                },
              ]}
            />
          }
        >
          {p.calendariosGoogle.length === 0 ? (
            <p className="eventos-texto-secundario cal-vacio">
              Elegí qué calendarios ver en Ajustes → Google Calendar.
            </p>
          ) : (
            <>
              {p.calendariosGoogle.map((c) => (
                <Fila key={c.id} clave={claveGoogle(c.id)} nombre={c.nombre} ocultas={p.ocultas} alternar={p.alternar}
                  estilo={{ background: c.color ?? undefined }} />
              ))}
              <Fila clave={CLAVE_GMAIL} nombre="Gmail (vuelos, reservas)" ocultas={p.ocultas} alternar={p.alternar} punto="cal-punto--gmail" />
            </>
          )}
        </Grupo>
      )}
    </div>
  );
}
