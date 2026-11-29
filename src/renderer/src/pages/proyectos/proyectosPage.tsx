import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Link2, Plus } from 'lucide-react';
import type { ListarProyectosCriterios, Miembro, Proyecto } from '../../types/proyectos';
import { PlantillaLayout } from '../plantillaLayout/plantillaLayout';
import { CartelError } from '../../components/comunes/cartelError';
import { ModalConfirmarEliminar } from '../../components/nodos/modalConfirmarEliminar';
import { TarjetaProyecto } from '../../components/proyectos/tarjetaProyecto';
import { ModalProyecto, type DatosProyecto } from '../../components/proyectos/modalProyecto';
import { ModalUnirseConEnlace } from '../../components/proyectos/modalUnirseConEnlace';
import { ModalSalidaPropietario } from '../../components/proyectos/modalSalidaPropietario';
import { useCambiosRemotos } from '../../hooks/useCambiosRemotos';
import { usarAvisos } from '../../hooks/usarAvisos';
import { obtenerUsuarioId } from '../../../lib/sesion';
import '../../styles/nodos.css';
import '../../styles/proyectos.css';

// Opciones de orden del listado: cada una es un campo y una dirección.
const ORDENES: { valor: string; texto: string; ordenarPor: ListarProyectosCriterios['ordenarPor']; direccion: ListarProyectosCriterios['direccion'] }[] = [
    { valor: 'nombre', texto: 'Nombre (A-Z)', ordenarPor: 'nombre', direccion: 'ASC' },
    { valor: 'recientes', texto: 'Más recientes', ordenarPor: 'fecha_creacion', direccion: 'DESC' },
    { valor: 'fin', texto: 'Fecha de fin', ordenarPor: 'fecha_fin', direccion: 'ASC' },
];

// Electron antepone "Error invoking remote method '...': Error: " al mensaje del main.
const limpiar = (e: unknown, porDefecto: string) =>
    (e instanceof Error ? e.message : porDefecto).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

export function ProyectosPage() {
    const navigate = useNavigate();
    const idUsuario = obtenerUsuarioId();
    const [proyectos, setProyectos] = useState<Proyecto[]>([]);
    const [busqueda, setBusqueda] = useState('');
    const [orden, setOrden] = useState(ORDENES[0].valor);
    const [ocultarFinalizados, setOcultarFinalizados] = useState(false);
    const [mostrarCrear, setMostrarCrear] = useState(false);
    const [mostrarUnirse, setMostrarUnirse] = useState(false);
    const [aEliminar, setAEliminar] = useState<Proyecto | null>(null);
    // Propietario que elimina con más integrantes: elige si pasar el proyecto o eliminarlo para todos.
    const [salida, setSalida] = useState<{ proyecto: Proyecto; candidatos: Miembro[] } | null>(null);
    const { confirmar } = usarAvisos();
    const [error, setError] = useState<string | null>(null);

    const cargar = useCallback(async () => {
        if (idUsuario === null) return;
        try {
            setProyectos(
                await window.api.listarProyectos({
                    idUsuario,
                    busqueda: busqueda || undefined,
                    incluirFinalizados: !ocultarFinalizados,
                    ordenarPor: ORDENES.find((o) => o.valor === orden)?.ordenarPor,
                    direccion: ORDENES.find((o) => o.valor === orden)?.direccion,
                }),
            );
        } catch (e) {
            console.error('No se pudo listar los proyectos', e);
            setError(e instanceof Error ? e.message : 'No se pudo cargar el listado.');
        }
    }, [busqueda, idUsuario, orden, ocultarFinalizados]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    // Si un proyecto desaparece del servidor o cambian los roles, se actualiza la lista.
    useCambiosRemotos('todos', () => void cargar(), { tipos: ['cambios_recibidos', 'proyecto_no_disponible'] });

    // Sin sesión no se muestra nada: se vuelve al login.
    if (idUsuario === null) return <Navigate to="/login" replace />;

    // El propietario elimina: si hay más integrantes, puede dejarle el proyecto a alguien en vez de borrarlo.
    const pedirEliminar = async (p: Proyecto) => {
        setError(null);
        let candidatos: Miembro[] = [];
        try {
            const miembros = await window.api.listarMiembros({ idProyecto: p.idProyecto, idUsuarioSolicitante: idUsuario });
            candidatos = miembros.filter((m) => m.activo && !m.pendiente && m.idUsuario !== idUsuario);
        } catch {
            // Sin conexión o el proyecto ya no está en el servidor: se ofrece solo eliminarlo.
        }
        if (candidatos.length > 0) setSalida({ proyecto: p, candidatos });
        else setAEliminar(p);
    };

    const eliminar = async (p: Proyecto) => {
        await window.api.eliminarProyecto({ idProyecto: p.idProyecto, idUsuario });
        await cargar();
    };

    // Editores y lectores salen del proyecto (el propietario elimina o pasa la propiedad).
    const salir = async (p: Proyecto) => {
        if (!await confirmar(`¿Salir de ${p.nombre}? Vas a dejar de verlo en tus proyectos.`, {
            titulo: 'Salir del proyecto', textoConfirmar: 'Salir', peligro: true,
        })) return;
        try {
            await window.api.quitarMiembro({ idProyecto: p.idProyecto, idUsuarioSolicitante: idUsuario, idUsuarioMiembro: idUsuario });
            await cargar();
        } catch (e) {
            setError(limpiar(e, 'No se pudo salir del proyecto.'));
        }
    };

    const crear = async (datos: DatosProyecto) => {
        await window.api.crearProyecto({ idUsuario, ...datos });
        setMostrarCrear(false);
        await cargar();
    };

    const unirse = async (enlace: string) => {
        await window.api.unirseAProyecto({ idUsuario, enlace: enlace.trim() });
        setMostrarUnirse(false);
        await cargar();
    };

    return (
        <PlantillaLayout
            titulo="Proyectos"
            idActivo="proyectos"
            usuario={{ nombre: 'Usuario' }}
            onBuscar={setBusqueda}
        >
            {error && <CartelError mensaje={error} onCerrar={() => setError(null)} />}

            <div className="proyectos-filtros">
                <label className="proyectos-filtros__orden">
                    Ordenar por
                    <select value={orden} onChange={(e) => setOrden(e.target.value)}>
                        {ORDENES.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                    </select>
                </label>
                <label className="proyectos-filtros__check">
                    <input type="checkbox" checked={ocultarFinalizados} onChange={(e) => setOcultarFinalizados(e.target.checked)} />
                    Ocultar finalizados
                </label>
            </div>

            <div className="proyectos-grilla">
                {proyectos.map((p) => (
                    <TarjetaProyecto
                        key={p.idProyecto}
                        proyecto={p}
                        onAbrir={(proyecto) => navigate(`/proyectos/${proyecto.idProyecto}`)}
                        onEliminar={(p) => void pedirEliminar(p)}
                        onSalir={(p) => void salir(p)}
                    />
                ))}

                <div className="tarjeta-crear-proyecto">
                    <button type="button" className="tarjeta-crear-proyecto__opcion" onClick={() => setMostrarCrear(true)}>
                        <span className="tarjeta-crear-proyecto__mas"><Plus size={22} /></span>
                        Crear proyecto
                    </button>
                    <button type="button" className="tarjeta-crear-proyecto__opcion" onClick={() => setMostrarUnirse(true)}>
                        <span className="tarjeta-crear-proyecto__mas"><Link2 size={20} /></span>
                        Unirme con enlace
                    </button>
                </div>
            </div>

            {mostrarCrear && (
                <ModalProyecto onCancelar={() => setMostrarCrear(false)} onGuardar={crear} />
            )}

            {mostrarUnirse && (
                <ModalUnirseConEnlace onCancelar={() => setMostrarUnirse(false)} onUnirse={unirse} />
            )}

            {aEliminar && (
                <ModalConfirmarEliminar
                    titulo="Eliminar proyecto"
                    mensaje={
                        <>
                            ¿Seguro que querés eliminar <strong>{aEliminar.nombre}</strong>? Esta
                            acción no se puede deshacer.
                        </>
                    }
                    onCancelar={() => setAEliminar(null)}
                    onConfirmar={async () => {
                        try {
                            await eliminar(aEliminar);
                        } catch (e) {
                            console.error('No se pudo eliminar el proyecto', e);
                            setError(limpiar(e, 'No se pudo eliminar el proyecto.'));
                        } finally {
                            setAEliminar(null);
                        }
                    }}
                />
            )}

            {salida && (
                <ModalSalidaPropietario
                    nombreProyecto={salida.proyecto.nombre}
                    candidatos={salida.candidatos}
                    motivo="eliminar"
                    onCancelar={() => setSalida(null)}
                    onPasarYSalir={async (mail) => {
                        await window.api.pasarPropiedadYSalir({
                            idProyecto: salida.proyecto.idProyecto, idUsuarioSolicitante: idUsuario, mailNuevoPropietario: mail,
                        });
                        setSalida(null);
                        await cargar();
                    }}
                    onEliminarParaTodos={async () => {
                        if (!await confirmar(`¿Eliminar ${salida.proyecto.nombre} para todos? Esta acción no se puede deshacer.`, {
                            titulo: 'Eliminar para todos', textoConfirmar: 'Eliminar', peligro: true,
                        })) return;
                        await eliminar(salida.proyecto);
                        setSalida(null);
                    }}
                />
            )}
        </PlantillaLayout>
    );
}