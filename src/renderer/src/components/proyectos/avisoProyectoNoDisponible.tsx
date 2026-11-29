import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FolderInput } from 'lucide-react';
import { Boton } from '../comunes/boton';
import { useCambiosRemotos } from '../../hooks/useCambiosRemotos';
import { obtenerUsuarioId } from '../../../lib/sesion';
import '../../styles/nodos.css';
import '../../styles/proyectos.css';

interface NoDisponible { idProyecto: number; nombre: string }

// Electron antepone "Error invoking remote method '...': Error: " al mensaje del main.
const limpiar = (e: unknown) =>
    (e instanceof Error ? e.message : 'No se pudo completar.').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// Cuando un proyecto compartido desaparece del servidor (el propietario lo eliminó o te quitaron),
// se pregunta si guardar una copia local de sus carpetas y archivos o borrarlo de la compu.
export function AvisoProyectoNoDisponible() {
    const idUsuario = obtenerUsuarioId();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [pendientes, setPendientes] = useState<NoDisponible[]>([]);
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const cargar = useCallback(async () => {
        if (idUsuario === null) return;
        try { setPendientes(await window.api.listarProyectosNoDisponibles({ idUsuario })); }
        catch (e) { console.warn('No se pudieron revisar los proyectos no disponibles', e); }
    }, [idUsuario]);

    useEffect(() => { void cargar(); }, [cargar]);
    useCambiosRemotos('todos', () => void cargar(), { tipos: ['proyecto_no_disponible'] });

    const actual = pendientes[0];
    if (!actual || idUsuario === null) return null;

    const resolver = async (guardarCopia: boolean) => {
        setOcupado(true);
        setError(null);
        try {
            await window.api.resolverProyectoNoDisponible({ idProyecto: actual.idProyecto, idUsuario, guardarCopia });
            setPendientes((l) => l.slice(1));
            // Si estaba adentro de ese proyecto, vuelve al listado.
            if (pathname.startsWith(`/proyectos/${actual.idProyecto}`)) navigate('/proyectos');
        } catch (e) {
            setError(limpiar(e));
        } finally {
            setOcupado(false);
        }
    };

    return (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="proyecto-no-disponible-titulo">
            <div className="modal no-disponible">
                <span className="no-disponible__icono" aria-hidden="true"><FolderInput size={22} /></span>
                <h3 className="modal__titulo" id="proyecto-no-disponible-titulo">
                    El proyecto «{actual.nombre}» ya no está disponible
                </h3>
                <p className="modal__texto">
                    El propietario eliminó el proyecto o te quitó de él. ¿Querés guardar una copia local?
                </p>
                <p className="no-disponible__detalle">
                    La copia queda en Proyectos como <strong>«{actual.nombre} (copia)»</strong>, con sus archivos, tareas,
                    eventos y metas, pero solo en tu compu: ya no se comparte ni se sincroniza.
                </p>
                {error && <p className="salida-propietario__error" role="alert">{error}</p>}
                <div className="modal__acciones">
                    <Boton variante="contorno" disabled={ocupado} onClick={() => void resolver(false)}>No, borrarlo</Boton>
                    <Boton disabled={ocupado} onClick={() => void resolver(true)}>
                        {ocupado ? 'Guardando…' : 'Guardar copia'}
                    </Boton>
                </div>
            </div>
        </div>
    );
}
