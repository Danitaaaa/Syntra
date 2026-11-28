import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, Eye, X } from 'lucide-react';
import { DATOS_AGENDA, type DatoAgenda } from '../../types/chatIA';

interface Props {
  activa: boolean;
  setActiva: (activa: boolean) => void;
  datos: DatoAgenda[];
  setDatos: (datos: DatoAgenda[]) => void;
}

// Qué datos tuyos ve la IA: se prende o apaga todo, se elige uno por uno y se puede ver el texto exacto que se manda.
export function DatosAgendaIA({ activa, setActiva, datos, setDatos }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto]);

  const alternar = (dato: DatoAgenda) =>
    setDatos(datos.includes(dato) ? datos.filter((d) => d !== dato) : [...datos, dato]);

  const verTexto = async () => {
    try {
      setVista(await window.api.verAgendaChat({ datosAgenda: datos }));
    } catch {
      setVista('No se pudo armar el texto.');
    }
  };

  const etiqueta = !activa || datos.length === 0
    ? 'Sin tus datos'
    : datos.length === DATOS_AGENDA.length ? 'Usa todos tus datos' : `Usa ${datos.length} de ${DATOS_AGENDA.length} datos`;

  return (
    <div className="chat-ia__datos" ref={ref}>
      <button
        type="button"
        className={`chat-ia__agenda${activa && datos.length ? ' chat-ia__agenda--activa' : ''}`}
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        title="Elegí qué datos tuyos puede ver la IA"
      >
        <CalendarDays size={14} aria-hidden="true" />
        {etiqueta}
        <ChevronDown size={12} aria-hidden="true" />
      </button>

      {abierto && (
        <div className="chat-ia__datos-menu" role="dialog" aria-label="Datos que ve la IA">
          <label className="chat-ia__datos-todo">
            <input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
            La IA puede usar mis datos de Syntra
          </label>
          <p className="chat-ia__datos-ayuda">Se mandan solo con tus mensajes y no se guardan en la IA. Elegí cuáles:</p>
          <div className="chat-ia__datos-lista">
            {DATOS_AGENDA.map(({ dato, nombre }) => (
              <label key={dato} className={activa ? '' : 'chat-ia__datos--apagado'}>
                <input type="checkbox" disabled={!activa} checked={datos.includes(dato)} onChange={() => alternar(dato)} />
                {nombre}
              </label>
            ))}
          </div>
          <div className="chat-ia__datos-acciones">
            <button type="button" disabled={!activa} onClick={() => setDatos(DATOS_AGENDA.map((d) => d.dato))}>Todos</button>
            <button type="button" disabled={!activa} onClick={() => setDatos([])}>Ninguno</button>
            <button type="button" disabled={!activa || datos.length === 0} onClick={() => void verTexto()}>
              <Eye size={14} aria-hidden="true" /> Ver lo que se manda
            </button>
          </div>
        </div>
      )}

      {vista !== null && (
        <div className="visor-overlay" onClick={() => setVista(null)}>
          <div className="chat-ia__vista" role="dialog" aria-label="Lo que se le manda a la IA" onClick={(e) => e.stopPropagation()}>
            <header>
              <h3>Lo que se le manda a la IA</h3>
              <button type="button" onClick={() => setVista(null)} aria-label="Cerrar"><X size={18} /></button>
            </header>
            <pre>{vista}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
