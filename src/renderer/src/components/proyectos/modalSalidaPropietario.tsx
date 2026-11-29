import { useState } from 'react';
import { Crown } from 'lucide-react';
import { Boton } from '../comunes/boton';
import type { Miembro } from '../../types/proyectos';
import '../../styles/nodos.css';
import '../../styles/proyectos.css';

interface Props {
    nombreProyecto: string;
    // Integrantes activos que pueden quedar como propietario (sin el propietario actual ni pendientes).
    candidatos: Miembro[];
    // Al eliminar se ofrece también borrarlo para todos; al salir, solo pasar la propiedad.
    motivo: 'eliminar' | 'salir';
    onPasarYSalir: (mail: string) => Promise<void>;
    onEliminarParaTodos?: () => Promise<void>;
    onCancelar: () => void;
}

const ETIQUETA_ROL = { propietario: 'Propietario', editor: 'Editor', lector: 'Solo lectura' } as const;

// Electron antepone "Error invoking remote method '...': Error: " al mensaje del main.
const limpiar = (e: unknown) =>
    (e instanceof Error ? e.message : 'Ocurrió un error')
        .replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// El propietario que se va elige quién queda a cargo del proyecto antes de salir.
export function ModalSalidaPropietario({
    nombreProyecto, candidatos, motivo, onPasarYSalir, onEliminarParaTodos, onCancelar,
}: Props) {
    const [elegido, setElegido] = useState(candidatos.find((m) => m.rol === 'editor')?.mail ?? candidatos[0]?.mail ?? '');
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const hacer = async (accion: () => Promise<void>) => {
        setOcupado(true);
        setError(null);
        try {
            await accion();
        } catch (e) {
            setError(limpiar(e));
            setOcupado(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={ocupado ? undefined : onCancelar} role="dialog" aria-modal="true" aria-labelledby="salida-propietario-titulo">
            <div className="modal salida-propietario" onClick={(e) => e.stopPropagation()}>
                <h3 className="modal__titulo" id="salida-propietario-titulo">
                    {motivo === 'eliminar' ? 'Eliminar proyecto' : 'Salir del proyecto'}
                </h3>
                <p className="modal__texto">
                    {motivo === 'eliminar'
                        ? <>Hay más integrantes en <strong>{nombreProyecto}</strong>. Podés dejarle el proyecto a alguien y salir, o eliminarlo para todos.</>
                        : <>Sos el propietario de <strong>{nombreProyecto}</strong>. Antes de salir, elegí quién queda a cargo.</>}
                </p>

                <fieldset className="salida-propietario__lista">
                    <legend>Nuevo propietario</legend>
                    {candidatos.map((m) => (
                        <label key={m.mail} className={`salida-propietario__opcion${elegido === m.mail ? ' salida-propietario__opcion--elegida' : ''}`}>
                            <input
                                type="radio"
                                name="nuevo-propietario"
                                value={m.mail}
                                checked={elegido === m.mail}
                                disabled={ocupado}
                                onChange={() => setElegido(m.mail)}
                            />
                            <span className="salida-propietario__nombre">
                                {m.nombre?.trim() || m.mail}
                                <small>{m.mail}</small>
                            </span>
                            <span className="salida-propietario__rol">
                                {elegido === m.mail ? <><Crown size={14} aria-hidden="true" /> Propietario</> : ETIQUETA_ROL[m.rol]}
                            </span>
                        </label>
                    ))}
                </fieldset>
                <p className="salida-propietario__nota">Le va a llegar un aviso de que ahora es el propietario.</p>

                {error && <p className="salida-propietario__error" role="alert">{error}</p>}

                <div className="modal__acciones">
                    <Boton variante="contorno" onClick={onCancelar} disabled={ocupado}>Cancelar</Boton>
                    {motivo === 'eliminar' && onEliminarParaTodos && (
                        <Boton variante="contorno" className="salida-propietario__eliminar" onClick={() => void hacer(onEliminarParaTodos)} disabled={ocupado}>
                            Eliminar para todos
                        </Boton>
                    )}
                    <Boton onClick={() => void hacer(() => onPasarYSalir(elegido))} disabled={ocupado || !elegido}>
                        {ocupado ? 'Guardando…' : 'Pasar y salir'}
                    </Boton>
                </div>
            </div>
        </div>
    );
}
