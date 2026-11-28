import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PlantillaLayout } from '../plantillaLayout/plantillaLayout';
import { Evento, CrearEventoInput, ModificarEventoInput, Prioridad, Recordatorio, UnidadTiempo, ItemAgenda, GrupoAgenda } from '../../types/eventos';
import { Categoria as CategoriaRegistro } from '../../types/categorias';
import type { RolMiembro } from '../../types/proyectos';
import { obtenerUsuarioId } from '../../../lib/sesion';
import { puede, rolDe } from '../../permisos';
import { useCambiosRemotos } from '../../hooks/useCambiosRemotos';
import { useEdicionDeElemento } from '../../hooks/useEdicionCompartida';
import { usarAvisos } from '../../hooks/usarAvisos';
import { BannerEdicion } from '../../components/proyectos/bannerEdicion';
import { ConflictosProyecto } from '../../components/proyectos/conflictosProyecto';
import { BotonGoogleCalendar } from '../../components/eventos/botonGoogleCalendar';
import type { CalendarioVisible, CambioTraido, EventoOtroCalendario } from '../../types/calendarioGoogle';
import { usarPreferencia } from '../../hooks/usarPreferencia';
import { TONOS, claseTono, tonoDeMateria } from '../../utils/tonos';
import { colorCss, colorDeTono } from '../../utils/coloresCss';
import { conTeclado } from '../../utils/conTeclado';
import {
  PanelCalendarios, CAPAS, CLAVE_GMAIL, claveCapa, claveCategoria, claveGoogle, type GrupoCategorias,
} from '../../components/eventos/panelCalendarios';
import '../../styles/eventos.css';

const UNIDADES: { valor: UnidadTiempo; etiqueta: string }[] = [
  { valor: 'minutos', etiqueta: 'minutos' },
  { valor: 'horas', etiqueta: 'horas' },
  { valor: 'dias', etiqueta: 'días' },
  { valor: 'semanas', etiqueta: 'semanas' },
];

const ETIQUETA_PRIORIDAD: Record<Prioridad, string> = {
  leve: 'Leve',
  media: 'Media',
  importante: 'Importante',
};

const MAX_EVENTOS_VISIBLES_POR_DIA = 3;

const horaCorta = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const diaYHora = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

function primerDiaYCantidad(anio: number, mesIndex: number): { inicio: number; dias: number } {
  const inicio = new Date(anio, mesIndex, 1).getDay();
  const dias = new Date(anio, mesIndex + 1, 0).getDate();
  return { inicio, dias };
}

function formatoFechaISO(anio: number, mesIndex: number, dia: number): string {
  const mm = String(mesIndex + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  return `${anio}-${mm}-${dd}`;
}

function fechaLocalISO(anio: number, mesIndex: number, dia: number, hora: string): string {
  return `${formatoFechaISO(anio, mesIndex, dia)}T${hora}:00`;
}

const NOMBRES_MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

// A dónde lleva cada cosa de la agenda (se edita en su pantalla).
const RUTA_AGENDA: Record<GrupoAgenda, (item: ItemAgenda) => string> = {
  clases: () => '/horarios',
  sesiones: (item) => `/sesiones/${item.id}`,
  material: () => '/repeticion-espaciada',
  metas: () => '/dashboard',
};
const NOMBRE_CAPA = Object.fromEntries(CAPAS.map((c) => [c.capa, c.nombre])) as Record<GrupoAgenda, string>;

// Para "ocultar repetidos": el mismo título sin mayúsculas, tildes ni los prefijos que agrega Syntra.
const normalizar = (titulo: string) =>
  titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^(meta|repasar|estudiar [^:]+):\s*/, '').replace(/\s+/g, ' ').trim();

const diaDe = (inicio: string, todoElDia: boolean) => {
  if (todoElDia) return inicio.slice(0, 10);
  const f = new Date(inicio);
  return formatoFechaISO(f.getFullYear(), f.getMonth(), f.getDate());
};

function mensajeDeError(err: unknown, porDefecto: string): string {
  // Electron antepone "Error invoking remote method ...: Error: " al mensaje real.
  const texto = err instanceof Error ? err.message : '';
  const limpio = texto.replace(/^Error invoking remote method '[^']*': (Error: )?/, '').trim();
  return limpio || porDefecto;
}

function EventosContenido({ usuarioId }: { usuarioId: number }): JSX.Element {
  const avisos = usarAvisos();
  const hoy = new Date();
  const navigate = useNavigate();
  const location = useLocation();

  // Modo proyecto: la ruta /proyectos/:id/eventos trae el id del proyecto.
  // En /eventos no hay id: se muestran los eventos personales + los de todos mis proyectos.
  const { id: idParametro } = useParams();
  const idProyecto = idParametro ? Number(idParametro) : undefined;
  const [nombreProyecto, setNombreProyecto] = useState<string | null>(null);

  // Rol en el proyecto (solo en modo proyecto). En /eventos los eventos personales son del usuario;
  // los de proyectos que aparecen ahí los valida el main según el rol que tenga en cada uno.
  const [rolProyecto, setRolProyecto] = useState<RolMiembro | null>(null);
  const rol: RolMiembro | null = idProyecto === undefined ? 'propietario' : rolProyecto;

  const [busqueda, setBusqueda] = useState('');
  const usuarioLogueado = 'Usuario';

  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mesIndex, setMesIndex] = useState(hoy.getMonth());
  const [eventos, setEventos] = useState<Evento[]>([]);
  // De Google: eventos de otros calendarios (solo se ven) y cambios hechos en Google que ya se trajeron.
  const [otros, setOtros] = useState<EventoOtroCalendario[]>([]);
  const [cambiosGoogle, setCambiosGoogle] = useState<CambioTraido[]>([]);
  const [calendariosGoogle, setCalendariosGoogle] = useState<CalendarioVisible[]>([]);
  // Clases, sesiones de estudio, repasos de material y metas del mes (solo en el calendario personal).
  const [agenda, setAgenda] = useState<ItemAgenda[]>([]);
  const [categorias, setCategorias] = useState<CategoriaRegistro[]>([]);
  const [diaSeleccionado, setDiaSeleccionado] = useState<number>(hoy.getDate());
  const [modalAbierto, setModalAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);

  // Se guarda lo oculto (no lo visible): una categoría o calendario nuevo aparece tildado. Se recuerda al volver.
  const [listaOcultas, setListaOcultas] = usarPreferencia<string[]>(`calendario:${usuarioId}:ocultas`, []);
  const ocultas = useMemo(() => new Set(listaOcultas), [listaOcultas]);
  const [listaPlegados, setListaPlegados] = usarPreferencia<string[]>(`calendario:${usuarioId}:plegados`, []);
  const plegados = useMemo(() => new Set(listaPlegados), [listaPlegados]);
  const [ocultarRepetidos, setOcultarRepetidos] = usarPreferencia(`calendario:${usuarioId}:sinRepetidos`, false);
  const [errorCategoria, setErrorCategoria] = useState<string | null>(null);
  // Proyecto del evento que se está editando/creando: define qué categorías ofrece el formulario.
  const [formIdProyecto, setFormIdProyecto] = useState<number | null>(null);

  const [formTitulo, setFormTitulo] = useState('');
  const [formDescripcion, setFormDescripcion] = useState('');
  const [formCategoria, setFormCategoria] = useState('');
  const [formPrioridad, setFormPrioridad] = useState<Prioridad>('media');
  const [formHora, setFormHora] = useState('09:00');
  const [formNotificacionesActivas, setFormNotificacionesActivas] = useState(false);
  const [formRecordatorios, setFormRecordatorios] = useState<Recordatorio[]>([]);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  // Editar un evento de un proyecto compartido toma el bloqueo mientras el formulario está abierto.
  const edicionEvento = useEdicionDeElemento('evento', modalAbierto && editandoId !== null && editandoId > 0 ? editandoId : null);

  const { inicio, dias } = useMemo(() => primerDiaYCantidad(anio, mesIndex), [anio, mesIndex]);

  // Nombre del proyecto (solo en modo proyecto)
  useEffect(() => {
    if (idProyecto === undefined) {
      setNombreProyecto(null);
      return;
    }
    window.api
      .obtenerProyecto({ idProyecto, idUsuario: usuarioId })
      .then((p: { nombre: string }) => setNombreProyecto(p.nombre))
      .catch(console.error);
  }, [idProyecto, usuarioId]);

  // Rol del usuario en el proyecto (solo en modo proyecto)
  useEffect(() => {
    if (idProyecto === undefined) {
      setRolProyecto(null);
      return;
    }
    window.api
      .listarMiembros({ idProyecto, idUsuarioSolicitante: usuarioId })
      .then((m) => setRolProyecto(rolDe(m, usuarioId)))
      .catch((e) => {
        console.error(e);
        setRolProyecto(null);
      });
  }, [idProyecto, usuarioId]);

  // Si se llega desde el MiniCalendario con una fecha, se selecciona ese día
  useEffect(() => {
    const fecha = (location.state as { fecha?: string } | null)?.fecha;
    if (!fecha) return;
    const [a, m, d] = fecha.split('-').map(Number);
    if (!a || !m || !d) return;
    setAnio(a);
    setMesIndex(m - 1);
    setDiaSeleccionado(d);
  }, [location.state]);

  useEffect(() => {
    cargarEventos();
  }, [anio, mesIndex, idProyecto, usuarioId]);

  useEffect(() => {
    cargarCategorias();
  }, [usuarioId, idProyecto]);

  // Google Calendar usa los mismos colores que se ven acá (salen de la paleta elegida).
  useEffect(() => {
    if (idProyecto !== undefined) return;
    const colores = {
      tonos: TONOS.map((t) => colorDeTono(t.id)),
      material: colorCss('var(--color-accent)'),
      metas: colorCss('var(--color-warning)'),
    };
    if ([...colores.tonos, colores.material, colores.metas].every((c) => /^#[0-9a-f]{6}$/.test(c))) {
      window.api.coloresCalendarioGoogle(colores).catch(() => {});
    }
  }, [idProyecto]);

  // Cambios que llegan de otras PCs. En modo proyecto solo escucha ese proyecto;
  // en /eventos escucha todos (muestra personales + los de mis proyectos).
  // La recarga es silenciosa para que no parpadee el "Cargando...".
  useCambiosRemotos(idProyecto ?? 'todos', () => {
    cargarEventos(true).catch(console.error);
    cargarCategorias().catch(console.error);
  });

  async function cargarEventos(silencioso = false): Promise<void> {
    if (!silencioso) setCargando(true);
    try {
      const desde = fechaLocalISO(anio, mesIndex, 1, '00:00');
      const hasta = `${formatoFechaISO(anio, mesIndex, dias)}T23:59:59`;
      const resultado = await window.api.listarEventos({
        usuarioId,
        idProyecto, // undefined en /eventos
        desde,
        hasta,
      });
      setEventos(resultado);
      // Los otros calendarios de Google solo se muestran en el calendario personal.
      if (idProyecto === undefined) {
        window.api.eventosOtrosCalendarios({ desde, hasta }).then(setOtros).catch(() => setOtros([]));
        window.api.agendaEventos({ usuarioId, desde: new Date(desde).toISOString(), hasta: new Date(hasta).toISOString() })
          .then(setAgenda)
          .catch((e) => {
            console.error(e);
            setAgenda([]);
          });
      } else {
        setOtros([]);
        setAgenda([]);
      }
    } finally {
      if (!silencioso) setCargando(false);
    }
  }

  // En un proyecto: solo las de ese proyecto (compartidas). En /eventos: las personales y, aparte,
  // las de mis proyectos (solo para filtrar).
  const puedeGestionarCategorias = puede(rol, 'evento.editar'); // crear/editar/eliminar: propietario y editor

  const gruposCategorias = useMemo(() => {
    const propias = categorias.filter((c) => idProyecto !== undefined || c.idProyecto == null);
    const grupos: GrupoCategorias[] = [{
      clave: 'propias',
      titulo: null,
      items: propias.map((registro) => ({
        nombre: registro.nombre, registro, editable: puedeGestionarCategorias,
      })),
    }];
    if (idProyecto === undefined) {
      // Las de proyectos se muestran por proyecto, solo para tildar/destildar (se editan dentro del proyecto).
      for (const c of categorias.filter((x) => x.idProyecto != null)) {
        const clave = `p${c.idProyecto}`;
        let g = grupos.find((x) => x.clave === clave);
        if (!g) {
          g = { clave, titulo: c.nombreProyecto ?? `Proyecto ${c.idProyecto}`, items: [] };
          grupos.push(g);
        }
        g.items.push({ nombre: c.nombre, registro: c, editable: false });
      }
    }
    return grupos;
  }, [categorias, idProyecto, puedeGestionarCategorias]);

  // Nombres que ofrece el formulario de evento según el proyecto al que pertenece (null = personal).
  function opcionesCategoria(idProy: number | null, actual?: string): string[] {
    const propias = categorias.filter((c) => (c.idProyecto ?? null) === idProy).map((c) => c.nombre);
    const nombres = [...propias];
    if (actual && !nombres.includes(actual)) nombres.push(actual);
    return nombres;
  }
  const opcionesForm = useMemo(
    () => opcionesCategoria(formIdProyecto, formCategoria),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categorias, formIdProyecto, formCategoria]
  );

  async function cargarCategorias(): Promise<void> {
    // En un proyecto: solo las de ese proyecto. En /eventos: personales + las de mis proyectos.
    const resultado: CategoriaRegistro[] = await window.api.listarCategorias({ usuarioId, idProyecto });
    setCategorias(resultado);
  }

  async function agregarCategoria(nombre: string): Promise<void> {
    const existe = gruposCategorias[0].items.some((i) => i.nombre.toLowerCase() === nombre.toLowerCase());
    if (existe) {
      setErrorCategoria('Ya existe una categoría con ese nombre.');
      return;
    }
    try {
      setErrorCategoria(null);
      await window.api.crearCategoria({ usuarioId, idProyecto, nombre });
      await cargarCategorias();
    } catch (err) {
      setErrorCategoria(mensajeDeError(err, 'No se pudo crear la categoría.'));
    }
  }

  async function guardarRenombreCategoria(id: number, nombre: string): Promise<void> {
    const actual = categorias.find((c) => c.id === id);
    if (!nombre || !actual || nombre === actual.nombre) return;
    try {
      setErrorCategoria(null);
      await window.api.modificarCategoria({ usuarioId, id, nombre });
      await cargarCategorias();
    } catch (err) {
      setErrorCategoria(mensajeDeError(err, 'No se pudo renombrar la categoría.'));
    }
  }

  async function cambiarColorCategoria(id: number, tono: number | null): Promise<void> {
    try {
      setErrorCategoria(null);
      await window.api.modificarCategoria({ usuarioId, id, tono });
      await cargarCategorias();
      window.api.actualizarCalendarioGoogle().catch(() => {});
    } catch (err) {
      setErrorCategoria(mensajeDeError(err, 'No se pudo cambiar el color.'));
    }
  }

  // El color de un evento es el de su categoría (el que se eligió o, si no, el automático por el nombre).
  function tonoDeCategoria(evento: Evento): number {
    const propia = categorias.find((c) => c.nombre === evento.categoria && (c.idProyecto ?? null) === (evento.idProyecto ?? null));
    return propia?.tono ?? tonoDeMateria(evento.categoria, []);
  }

  async function eliminarCategoria(categoria: CategoriaRegistro): Promise<void> {
    try {
      setErrorCategoria(null);
      await window.api.eliminarCategoria({ usuarioId, id: categoria.id });
      await cargarCategorias();
    } catch (err) {
      setErrorCategoria(mensajeDeError(err, 'No se pudo eliminar la categoría.'));
    }
  }

  // Los eventos guardan la categoría como texto: solo se ocultan las que el usuario destildó.
  const eventosVisibles = useMemo(
    () => (ocultas.has(claveCapa('eventos')) ? [] : eventos.filter((e) => !ocultas.has(claveCategoria(e.categoria)))),
    [eventos, ocultas]
  );
  const agendaVisible = useMemo(() => agenda.filter((a) => !ocultas.has(claveCapa(a.grupo))), [agenda, ocultas]);

  // De Google: sin los calendarios destildados, sin lo de Gmail si se ocultó y, si se pidió, sin lo que ya está en Syntra.
  const otrosVisibles = useMemo(() => {
    const deSyntra = new Set([
      ...eventos.map((e) => `${diaDe(new Date(e.fecha).toISOString(), false)}|${normalizar(e.titulo)}`),
      ...agenda.map((a) => `${diaDe(a.inicio, a.todoElDia)}|${normalizar(a.titulo)}`),
    ]);
    return otros.filter((e) => !ocultas.has(claveGoogle(e.idCalendario))
      && !(e.deGmail && ocultas.has(CLAVE_GMAIL))
      && !(ocultarRepetidos && deSyntra.has(`${diaDe(e.inicio, e.todoElDia)}|${normalizar(e.titulo)}`)));
  }, [otros, eventos, agenda, ocultas, ocultarRepetidos]);

  const alternarEn = (lista: string[], clave: string) => (lista.includes(clave) ? lista.filter((c) => c !== clave) : [...lista, clave]);

  function mostrarClaves(claves: string[], visibles: boolean): void {
    setListaOcultas((prev) => (visibles ? prev.filter((c) => !claves.includes(c)) : [...new Set([...prev, ...claves])]));
  }

  function eventosDelDia(dia: number): Evento[] {
    const fechaBuscada = formatoFechaISO(anio, mesIndex, dia);
    return eventosVisibles.filter((evento) => {
      const fechaEvento = new Date(evento.fecha);
      const fechaEventoISO = formatoFechaISO(
        fechaEvento.getFullYear(),
        fechaEvento.getMonth(),
        fechaEvento.getDate()
      );
      return fechaEventoISO === fechaBuscada;
    });
  }

  function otrosDelDia(dia: number): EventoOtroCalendario[] {
    const fechaBuscada = formatoFechaISO(anio, mesIndex, dia);
    return otrosVisibles.filter((e) => diaDe(e.inicio, e.todoElDia) === fechaBuscada);
  }

  function agendaDelDia(dia: number): ItemAgenda[] {
    const fechaBuscada = formatoFechaISO(anio, mesIndex, dia);
    return agendaVisible.filter((a) => diaDe(a.inicio, a.todoElDia) === fechaBuscada);
  }

  // Si el evento se movió desde Google en los últimos días, se avisa en su tarjeta.
  const cambioDe = (evento: Evento) => cambiosGoogle.find((c) => c.clave === `ev${evento.id}`);

  function cambiarMes(delta: number): void {
    const nuevo = new Date(anio, mesIndex + delta, 1);
    setAnio(nuevo.getFullYear());
    setMesIndex(nuevo.getMonth());
  }

  function abrirModalNuevoEvento(): void {
    if (!puede(rol, 'evento.crear')) return;
    setEditandoId(null);
    setFormTitulo('');
    setFormDescripcion('');
    const idProy = idProyecto ?? null;
    setFormIdProyecto(idProy);
    setFormCategoria(opcionesCategoria(idProy)[0] ?? '');
    setFormPrioridad('media');
    setFormHora('09:00');
    setFormNotificacionesActivas(false);
    setFormRecordatorios([]);
    setErrorForm(null);
    setModalAbierto(true);
  }

  function abrirModalEditarEvento(evento: Evento): void {
    if (evento.id < 0 || !puede(rol, 'evento.editar')) return;
    setEditandoId(evento.id);
    setFormTitulo(evento.titulo);
    setFormDescripcion(evento.descripcion ?? '');
    const idProy = evento.idProyecto ?? idProyecto ?? null;
    setFormIdProyecto(idProy);
    setFormCategoria(evento.categoria ?? opcionesCategoria(idProy)[0] ?? '');
    setFormPrioridad(evento.prioridad ?? 'media');
    const fechaEvento = new Date(evento.fecha);
    const hh = String(fechaEvento.getHours()).padStart(2, '0');
    const mm = String(fechaEvento.getMinutes()).padStart(2, '0');
    setFormHora(`${hh}:${mm}`);
    setFormNotificacionesActivas(evento.notificacionesActivas ?? false);
    setFormRecordatorios((evento.recordatorios ?? []).map((r) => ({ ...r })));
    setErrorForm(null);
    setModalAbierto(true);
  }

  function cambiarNotificacionesActivas(activas: boolean): void {
    setFormNotificacionesActivas(activas);
    if (!activas) {
      setFormRecordatorios([]);
    } else if (formRecordatorios.length === 0) {
      setFormRecordatorios([{ cantidad: 10, unidad: 'minutos' }]);
    }
  }

  function agregarRecordatorio(): void {
    setFormRecordatorios((prev) => [...prev, { cantidad: 10, unidad: 'minutos' }]);
  }

  function eliminarRecordatorio(indice: number): void {
    setFormRecordatorios((prev) => prev.filter((_, i) => i !== indice));
  }

  function actualizarRecordatorio(indice: number, cambios: Partial<Recordatorio>): void {
    setFormRecordatorios((prev) => prev.map((r, i) => (i === indice ? { ...r, ...cambios } : r)));
  }

  async function guardarEvento(): Promise<void> {
    if (!puede(rol, editandoId !== null ? 'evento.editar' : 'evento.crear')) {
      setErrorForm('Tu rol en este proyecto no permite hacer esto.');
      return;
    }
    if (editandoId !== null && !edicionEvento.puedeEditar) {
      setErrorForm('Ahora no se puede editar este evento: mirá el aviso de arriba.');
      return;
    }
    if (!formTitulo.trim()) {
      setErrorForm('El nombre del evento es obligatorio.');
      return;
    }
    if (formNotificacionesActivas && formRecordatorios.length === 0) {
      setErrorForm('Agregá al menos un recordatorio o desactivá las notificaciones.');
      return;
    }

    try {
      setErrorForm(null);

      if (editandoId !== null) {
        const cambios: ModificarEventoInput = {
          id: editandoId,
          usuarioId,
          titulo: formTitulo.trim(),
          descripcion: formDescripcion.trim() || null,
          categoria: formCategoria || 'Otro', // sin categorías en el contexto: queda 'Otro'
          prioridad: formPrioridad,
          fecha: fechaLocalISO(anio, mesIndex, diaSeleccionado, formHora),
          notificacionesActivas: formNotificacionesActivas,
          recordatorios: formNotificacionesActivas ? formRecordatorios : [],
        };
        await window.api.modificarEvento(cambios);
        // Sube la versión nueva al resto del proyecto (si es personal no hace nada).
        if (edicionEvento.clave) await edicionEvento.guardar();
      } else {
        const nuevoEvento: CrearEventoInput = {
          usuarioId,
          idProyecto, // undefined → evento personal; con valor → evento del proyecto
          titulo: formTitulo.trim(),
          descripcion: formDescripcion.trim() || null,
          lugar: null,
          fecha: fechaLocalISO(anio, mesIndex, diaSeleccionado, formHora),
          categoria: formCategoria || 'Otro', // sin categorías en el contexto: queda 'Otro'
          prioridad: formPrioridad,
          notificacionesActivas: formNotificacionesActivas,
          recordatorios: formNotificacionesActivas ? formRecordatorios : [],
        };
        await window.api.crearEvento(nuevoEvento);
      }

      setEditandoId(null);
      setModalAbierto(false);
      await cargarEventos();
      // Si el recordatorio ya tendría que haber sonado (por ejemplo, un evento dentro de 5 minutos
      // con aviso 10 minutos antes), sale ahora y no recién en la próxima revisión del minuto.
      if (formNotificacionesActivas) window.api.vigilarNotificaciones({ usuarioId }).catch(console.error);
    } catch (err) {
      console.error('Error al guardar evento:', err);
      setErrorForm('No se pudo guardar el evento. Revisá la consola para más detalles.');
    }
  }

  async function eliminarEvento(id: number): Promise<void> {
    if (id < 0 || !puede(rol, 'evento.eliminar')) return;
    try {
      await window.api.eliminarEvento({ id, usuarioId });
      await cargarEventos();
    } catch (err) {
      console.error('Error al eliminar evento:', err);
      avisos.error('No se pudo eliminar el evento.');
    }
  }

  const celdas: (number | null)[] = [
    ...Array(inicio).fill(null),
    ...Array.from({ length: dias }, (_, i) => i + 1),
  ];

  return (
    <PlantillaLayout
      titulo={idProyecto ? `Calendario · ${nombreProyecto ?? ''}` : 'Calendario'}
      idActivo={idProyecto ? 'proyectos' : 'calendario'}
      usuario={{ nombre: usuarioLogueado }}
      onBuscar={setBusqueda}
    >
      <div className="eventos-page">
        {idProyecto && (
          <button
            type="button"
            className="eventos-boton-nav"
            onClick={() => navigate(`/proyectos/${idProyecto}`)}
          >
            ← Volver al proyecto
          </button>
        )}

        <p className="eventos-instructivo">
          {idProyecto
            ? puede(rol, 'evento.crear')
              ? 'Eventos del proyecto. Seleccione la fecha e ingrese la actividad a registrar'
              : 'Eventos del proyecto. Tu rol es de solo lectura'
            : 'Seleccione la fecha e ingrese la actividad a registrar'}
        </p>

        <div className="eventos-columnas">
          <div className="eventos-col-calendario">
            <div className="eventos-encabezado">
              <h2 className="eventos-subtitulo">{NOMBRES_MES[mesIndex]} - {anio}</h2>
              <div className="eventos-acciones">
                <button className="eventos-boton-nav" onClick={() => cambiarMes(-1)}>‹</button>
                <button className="eventos-boton-nav" onClick={() => cambiarMes(1)}>›</button>
                <BotonGoogleCalendar
                  onEstado={(estado) => {
                    setCambiosGoogle(estado.ultimosCambios);
                    setCalendariosGoogle(estado.conectado && estado.verOtros ? estado.calendariosVisibles : []);
                  }}
                  onSincronizado={() => void cargarEventos(true)}
                />
                {puede(rol, 'evento.crear') && (
                  <button className="eventos-boton-primario" onClick={abrirModalNuevoEvento}>+ Nuevo Evento</button>
                )}
              </div>
            </div>

            <ConflictosProyecto idProyecto={idProyecto} entidad="evento" onResuelto={() => void cargarEventos()} />

            <div className="eventos-grilla">
              {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((letra, i) => (
                <div key={i} className="eventos-dia-semana">{letra}</div>
              ))}

              {celdas.map((dia, i) => {
                if (dia === null) {
                  return <div key={i} className="eventos-celda-vacia" />;
                }
                const eventosDia = eventosDelDia(dia);
                const seleccionado = dia === diaSeleccionado;
                const visibles = eventosDia.slice(0, MAX_EVENTOS_VISIBLES_POR_DIA);
                const agendaDia = agendaDelDia(dia);
                const agendaVisibles = agendaDia.slice(0, Math.max(0, MAX_EVENTOS_VISIBLES_POR_DIA - visibles.length));
                const otrosDia = otrosDelDia(dia);
                const otrosEnCelda = otrosDia.slice(0, Math.max(0, MAX_EVENTOS_VISIBLES_POR_DIA - visibles.length - agendaVisibles.length));
                const restantes = eventosDia.length + agendaDia.length + otrosDia.length - visibles.length - agendaVisibles.length - otrosEnCelda.length;

                return (
                  <div
                    key={i}
                    className={`eventos-celda${seleccionado ? ' eventos-celda--seleccionada' : ''}`}
                    onClick={() => setDiaSeleccionado(dia)}
                  >
                    {/* Con el teclado se elige el día desde el número (Tab y Enter). */}
                    <span
                      className="eventos-celda-numero"
                      role="button"
                      tabIndex={0}
                      aria-label={`Día ${dia}`}
                      aria-pressed={seleccionado}
                      onKeyDown={conTeclado(() => setDiaSeleccionado(dia))}
                    >
                      {dia}
                    </span>

                    {visibles.map((evento) => (
                      <div
                        key={evento.id}
                        className={`eventos-pildora eventos-pildora--evento ${claseTono(tonoDeCategoria(evento))}`}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          abrirModalEditarEvento(evento);
                        }}
                        onKeyDown={conTeclado(() => abrirModalEditarEvento(evento))}
                        title={
                          evento.id < 0
                            ? `${evento.titulo} (clase recurrente)`
                            : evento.nombreProyecto
                              ? `${evento.titulo} · ${evento.nombreProyecto}`
                              : evento.titulo
                        }
                      >
                        {evento.prioridad === 'importante' && <span className="eventos-importante" aria-label="Importante">! </span>}
                        {evento.titulo}
                        {!idProyecto && evento.nombreProyecto && (
                          <span className="eventos-chip-proyecto"> · {evento.nombreProyecto}</span>
                        )}
                      </div>
                    ))}

                    {agendaVisibles.map((a) => (
                      <div
                        key={a.clave}
                        className={`eventos-pildora eventos-pildora--agenda cal-capa--${a.grupo}`}
                        title={`${a.titulo} · ${NOMBRE_CAPA[a.grupo]}`}
                      >
                        {a.titulo}
                      </div>
                    ))}

                    {otrosEnCelda.map((e) => (
                      <div
                        key={e.id}
                        className="eventos-pildora eventos-pildora--google"
                        style={{ '--color-cal': e.color ?? undefined } as React.CSSProperties}
                        title={`${e.titulo} · ${e.deGmail ? 'Gmail' : e.calendario} (Google)`}
                      >
                        {e.titulo}
                      </div>
                    ))}

                    {restantes > 0 && <span className="eventos-mas">+{restantes} más</span>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="eventos-col-lateral">
            <h3 className="eventos-subtitulo-chico">{idProyecto ? 'Categorías' : 'Calendarios'}</h3>
            <PanelCalendarios
              modoProyecto={idProyecto !== undefined}
              grupos={gruposCategorias}
              ocultas={ocultas}
              alternar={(clave) => setListaOcultas((prev) => alternarEn(prev, clave))}
              mostrar={mostrarClaves}
              plegados={plegados}
              alternarPlegado={(clave) => setListaPlegados((prev) => alternarEn(prev, clave))}
              puedeGestionar={puedeGestionarCategorias}
              onCrear={agregarCategoria}
              onRenombrar={guardarRenombreCategoria}
              onColor={cambiarColorCategoria}
              onEliminar={eliminarCategoria}
              error={errorCategoria}
              calendariosGoogle={calendariosGoogle}
              ocultarRepetidos={ocultarRepetidos}
              setOcultarRepetidos={setOcultarRepetidos}
            />

            <h3 className="eventos-subtitulo-chico">Eventos del día</h3>
            {cargando && <p className="eventos-texto-secundario">Cargando...</p>}
            {!cargando && eventosDelDia(diaSeleccionado).length === 0 && agendaDelDia(diaSeleccionado).length === 0
              && otrosDelDia(diaSeleccionado).length === 0 && (
              <p className="eventos-texto-secundario">No hay eventos para este día.</p>
            )}
            {eventosDelDia(diaSeleccionado).map((evento) => (
              <div key={evento.id} className={`eventos-tarjeta eventos-tarjeta--evento ${claseTono(tonoDeCategoria(evento))}`}>
                <div className="eventos-tarjeta-cabecera">
                  <div className="eventos-tarjeta-titulo">{evento.titulo}</div>
                  <span className="eventos-badge">{evento.categoria}</span>
                </div>
                {evento.prioridad !== 'media' && (
                  <div className={`eventos-tarjeta-prioridad eventos-prioridad--${evento.prioridad}`}>
                    {evento.prioridad === 'importante' ? '! Importante' : 'Leve'}
                  </div>
                )}
                {!idProyecto && evento.nombreProyecto && (
                  <div className="eventos-tarjeta-meta">Proyecto: {evento.nombreProyecto}</div>
                )}
                <div className="eventos-tarjeta-meta">
                  {new Date(evento.fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                </div>
                {cambioDe(evento) && (
                  <div className="eventos-tarjeta-google">
                    Movido desde Google (antes {diaYHora(cambioDe(evento)!.antes)})
                  </div>
                )}
                {evento.descripcion && (
                  <div className="eventos-tarjeta-descripcion">{evento.descripcion}</div>
                )}
                {evento.notificacionesActivas && evento.recordatorios.length > 0 && (
                  <div className="eventos-tarjeta-meta eventos-tarjeta-meta--sep">
                    {evento.recordatorios
                      .map((r) => `${r.cantidad} ${UNIDADES.find((u) => u.valor === r.unidad)?.etiqueta}`)
                      .join(' · ')}
                  </div>
                )}
                {evento.id < 0 ? (
                  <div className="eventos-tarjeta-meta eventos-tarjeta-meta--sep">
                    Clase recurrente — se edita desde "Horarios de cursado"
                  </div>
                ) : (
                  (puede(rol, 'evento.editar') || puede(rol, 'evento.eliminar')) && (
                    <div className="eventos-tarjeta-acciones">
                      {puede(rol, 'evento.editar') && (
                        <button className="eventos-boton-nav" onClick={() => abrirModalEditarEvento(evento)}>Editar</button>
                      )}
                      {puede(rol, 'evento.eliminar') && (
                        <button className="eventos-boton-nav eventos-boton-nav--peligro" onClick={() => eliminarEvento(evento.id)}>Eliminar</button>
                      )}
                    </div>
                  )
                )}
              </div>
            ))}
            {agendaDelDia(diaSeleccionado).map((a) => (
              <div key={a.clave} className={`eventos-tarjeta eventos-tarjeta--agenda cal-capa--${a.grupo}`}>
                <div className="eventos-tarjeta-cabecera">
                  <div className="eventos-tarjeta-titulo">{a.titulo}</div>
                  <span className="eventos-badge">{NOMBRE_CAPA[a.grupo]}</span>
                </div>
                <div className="eventos-tarjeta-meta">
                  {a.todoElDia ? 'Todo el día' : `${horaCorta(a.inicio)} – ${horaCorta(a.fin)}`}
                </div>
                <div className="eventos-tarjeta-acciones">
                  <button className="eventos-boton-nav" onClick={() => navigate(RUTA_AGENDA[a.grupo](a))}>Ver</button>
                </div>
              </div>
            ))}
            {otrosDelDia(diaSeleccionado).map((e) => (
              <div key={e.id} className="eventos-tarjeta eventos-tarjeta--google" style={{ '--color-cal': e.color ?? undefined } as React.CSSProperties}>
                <div className="eventos-tarjeta-cabecera">
                  <div className="eventos-tarjeta-titulo">{e.titulo}</div>
                  <span className="eventos-badge">{e.deGmail ? 'Gmail' : e.calendario}</span>
                </div>
                <div className="eventos-tarjeta-meta">
                  {e.todoElDia ? 'Todo el día' : `${horaCorta(e.inicio)} – ${horaCorta(e.fin)}`}
                  {e.lugar ? ` · ${e.lugar}` : ''}
                </div>
                <div className="eventos-tarjeta-meta eventos-tarjeta-meta--sep">
                  De tu Google Calendar ({e.calendario}). Se edita desde Google.
                </div>
                <div className="eventos-tarjeta-acciones">
                  <button
                    className="eventos-boton-nav"
                    onClick={() => window.api.abrirEventoGoogle({ id: e.id }).catch((err) => avisos.error(mensajeDeError(err, 'No se pudo abrir en Google.')))}
                  >
                    Abrir en Google
                  </button>
                </div>
              </div>
            ))}
          </div>

          {modalAbierto && (
            <div className="eventos-overlay" role="dialog" aria-modal="true" aria-label="Evento">
              <div className="eventos-modal">
                <h3 className="eventos-modal-titulo">{editandoId !== null ? 'Editar Evento' : 'Nuevo Evento'}</h3>
                {editandoId !== null && edicionEvento.clave && (
                  <BannerEdicion estado={edicionEvento.estado} onReintentar={() => void edicionEvento.reintentar()} />
                )}
                {idProyecto && nombreProyecto && editandoId === null && (
                  <p className="eventos-texto-secundario">Se registrará en el proyecto «{nombreProyecto}».</p>
                )}

                <input
                  className="eventos-input"
                  placeholder="Ingrese el nombre del nuevo evento..." aria-label="Nombre del evento"
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                />
                <textarea
                  className="eventos-input eventos-input--area"
                  placeholder="Ingrese una breve descripción del nuevo evento..." aria-label="Descripción del evento"
                  value={formDescripcion}
                  onChange={(e) => setFormDescripcion(e.target.value)}
                />

                <label className="eventos-etiqueta">Categoría</label>
                {opcionesForm.length > 0 ? (
                  <select className="eventos-input" value={formCategoria} onChange={(e) => setFormCategoria(e.target.value)}>
                    {opcionesForm.map((nombre) => (
                      <option key={nombre} value={nombre}>{nombre}</option>
                    ))}
                  </select>
                ) : (
                  <p className="eventos-texto-secundario">
                    {formIdProyecto !== null
                      ? 'Este proyecto todavía no tiene categorías: el evento quedará como «Otro».'
                      : 'No tenés categorías personales: el evento quedará como «Otro».'}
                  </p>
                )}

                <label className="eventos-etiqueta">Hora</label>
                <input aria-label="Hora"
                  className="eventos-input"
                  type="time"
                  value={formHora}
                  onChange={(e) => setFormHora(e.target.value)}
                />

                <label className="eventos-etiqueta">Prioridad</label>
                <div className="eventos-prioridades">
                  {(['leve', 'media', 'importante'] as Prioridad[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`eventos-prioridad-boton eventos-prioridad--${p}${formPrioridad === p ? ' eventos-prioridad-boton--activa' : ''}`}
                      onClick={() => setFormPrioridad(p)}
                    >
                      {ETIQUETA_PRIORIDAD[p]}
                    </button>
                  ))}
                </div>

                <p className="eventos-pregunta-notif">¿Desea activar notificaciones para el evento?</p>
                <div className="eventos-opciones-notif">
                  <label className="eventos-opcion-radio">
                    <input type="radio" checked={formNotificacionesActivas} onChange={() => cambiarNotificacionesActivas(true)} /> Sí
                  </label>
                  <label className="eventos-opcion-radio">
                    <input type="radio" checked={!formNotificacionesActivas} onChange={() => cambiarNotificacionesActivas(false)} /> No
                  </label>
                </div>

                {formNotificacionesActivas && (
                  <div className="eventos-recordatorios">
                    {formRecordatorios.map((rec, indice) => (
                      <div key={indice} className="eventos-fila-recordatorio">
                        <span className="eventos-etiqueta-recordatorio">Notificación</span>
                        <input
                          className="eventos-input-numero"
                          type="number"
                          min={1}
                          max={999}
                          value={rec.cantidad}
                          onChange={(e) => actualizarRecordatorio(indice, { cantidad: Number(e.target.value) || 1 })}
                        />
                        <select
                          className="eventos-select-unidad"
                          value={rec.unidad}
                          onChange={(e) => actualizarRecordatorio(indice, { unidad: e.target.value as UnidadTiempo })}
                        >
                          {UNIDADES.map((u) => (
                            <option key={u.valor} value={u.valor}>{u.etiqueta}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="eventos-boton-quitar-recordatorio"
                          onClick={() => eliminarRecordatorio(indice)}
                          aria-label="Quitar recordatorio"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <button type="button" className="eventos-agregar-recordatorio" onClick={agregarRecordatorio}>
                      + Agregar notificación
                    </button>
                  </div>
                )}

                {errorForm && <div className="eventos-error">{errorForm}</div>}

                <div className="eventos-modal-acciones">
                  <button className="eventos-boton-cancelar" onClick={() => setModalAbierto(false)}>Cancelar</button>
                  <button className="eventos-boton-guardar" onClick={guardarEvento}
                    disabled={editandoId !== null && !edicionEvento.puedeEditar}>
                    {editandoId !== null ? 'Guardar cambios' : '+'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </PlantillaLayout>
  );
}

// Lee la sesión; si no hay usuario logueado, vuelve al login.
export function EventosPage(): JSX.Element {
  const usuarioId = obtenerUsuarioId();
  if (usuarioId === null) return <Navigate to="/login" replace />;
  return <EventosContenido usuarioId={usuarioId} />;
}