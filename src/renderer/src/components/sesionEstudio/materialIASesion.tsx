import { useEffect, useState } from 'react';
import { Brain, ClipboardList, Pencil, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MapaMentalDibujo } from '../ia/mapaMentalDibujo';
import type { MapaMental } from '../../types/ia';
import type { SesionEstudio } from '../../types/sesionesEstudio';
import '../../styles/metodosIA.css';
import '../../styles/sesionesEstudio.css';
import '../../styles/visor.css';

type MaterialDeSesion = SesionEstudio['materialesIA'][number];

// Lo que se generó con IA para la sesión. Los mapas se ven en chiquito y al tocarlos se agrandan (como un visor);
// para editarlos se va a Mapas mentales, en Métodos de estudio (es el único lugar donde se editan).
export function MaterialIASesion({ materiales }: { materiales: MaterialDeSesion[] }) {
  const navigate = useNavigate();
  const [mapas, setMapas] = useState<Record<number, MapaMental>>({});
  const [abierto, setAbierto] = useState<MaterialDeSesion | null>(null);

  useEffect(() => {
    for (const m of materiales.filter((x) => x.tipo === 'mapaMental')) {
      window.api
        .obtenerMaterialIA({ idMaterialIA: m.idMaterialIA })
        .then((r) => setMapas((actuales) => ({ ...actuales, [m.idMaterialIA]: r.contenido as MapaMental })))
        .catch(() => undefined);
    }
  }, [materiales]);

  return (
    <div className="sesion-ia">
      {materiales.map((m) =>
        m.tipo === 'mapaMental' ? (
          <button
            key={m.idMaterialIA}
            type="button"
            className="sesion-ia__mini"
            onClick={() => setAbierto(m)}
            aria-label={`Ver el mapa mental ${m.titulo} en grande`}
            title="Ver en grande"
          >
            <span className="sesion-ia__mini-dibujo" aria-hidden="true">
              {mapas[m.idMaterialIA] ? <MapaMentalDibujo mapa={mapas[m.idMaterialIA]} /> : null}
            </span>
            <span className="sesion-ia__titulo"><Brain size={14} aria-hidden="true" /> {m.titulo}</span>
          </button>
        ) : (
          <div key={m.idMaterialIA} className="sesion-ia__fila">
            <span className="sesion-ia__titulo"><ClipboardList size={14} aria-hidden="true" /> {m.titulo}</span>
            <button type="button" className="sesion-ia__boton" onClick={() => navigate(`/cuestionarios/${m.idMaterialIA}/resolver`)}>
              Resolver
            </button>
          </div>
        ),
      )}

      {abierto && mapas[abierto.idMaterialIA] && (
        <div className="visor-overlay" role="dialog" aria-modal="true" aria-label={abierto.titulo} onClick={() => setAbierto(null)}>
          <div className="sesion-ia__visor" onClick={(e) => e.stopPropagation()}>
            <header>
              <h3>{abierto.titulo}</h3>
              <button type="button" className="sesion-ia__boton" onClick={() => navigate(`/mapas-mentales/${abierto.idMaterialIA}`)}>
                <Pencil size={14} aria-hidden="true" /> Editar en Mapas mentales
              </button>
              <button type="button" className="sesion-ia__cerrar" onClick={() => setAbierto(null)} aria-label="Cerrar">
                <X size={18} />
              </button>
            </header>
            <div className="sesion-ia__visor-dibujo">
              <MapaMentalDibujo mapa={mapas[abierto.idMaterialIA]} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
