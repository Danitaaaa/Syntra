// Cuando la IA en línea no puede responder (sin internet o falló) y la IA local está apagada en Ajustes,
// se pregunta acá: usarla esta vez, ir a Ajustes para prenderla o cancelar.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CloudOff } from 'lucide-react';
import '../../styles/ia.css';

export function PreguntaIALocal() {
  const navigate = useNavigate();
  const [id, setId] = useState<string | null>(null);

  useEffect(() => window.api.onPreguntarIALocal((pedido) => setId(pedido.id)), []);

  if (!id) return null;

  const responder = (usar: boolean) => {
    void window.api.responderIALocal({ id, usar }).catch(() => {});
    setId(null);
  };

  return (
    <div className="visor-overlay" role="dialog" aria-modal="true" aria-label="Usar la IA local">
      <div className="ia-modal pregunta-ia-local" role="alertdialog" aria-labelledby="pregunta-ia-local-titulo">
        <span className="pregunta-ia-local__icono" aria-hidden="true"><CloudOff size={26} /></span>
        <h3 id="pregunta-ia-local-titulo">No hay conexión con la IA en línea</h3>
        <p>
          La IA local está apagada en Ajustes. Podés usarla esta vez (corre en tu compu, puede tardar más y ser menos precisa)
          o prenderla para que se use siempre que no haya internet.
        </p>
        <div className="pregunta-ia-local__acciones">
          <button type="button" className="visor-boton visor-boton--contorno" onClick={() => responder(false)}>Cancelar</button>
          <button type="button" className="visor-boton visor-boton--contorno" onClick={() => { responder(false); navigate('/ajustes'); }}>
            Ir a Ajustes
          </button>
          <button type="button" className="visor-boton" autoFocus onClick={() => responder(true)}>Usar la IA local esta vez</button>
        </div>
      </div>
    </div>
  );
}
