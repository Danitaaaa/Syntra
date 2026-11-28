import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Brain, CalendarDays, ClipboardList, Feather, FolderOpen, Lightbulb, Plus, RefreshCw, RotateCcw, Scale, ScrollText, Sparkles, Target, Timer, Trash2, X, Zap, type LucideIcon } from 'lucide-react';
import { CartelError } from '../comunes/cartelError';
import { VentanaIA, avisarGuardadoIA, usarSegundoPlano } from '../materialIA/segundoPlano';
import { ModalFlashcardsIA } from '../materialIA/modalFlashcardsIA';
import { ModalResumenIA } from '../materialIA/modalResumenIA';
import { GenerarConIA } from '../ia/generarConIA';
import { SelectorMateriales } from '../materialIA/selectorMateriales';
import { usarArchivosMaterial } from '../../hooks/usarArchivosMaterial';
import { usarAvisos } from '../../hooks/usarAvisos';
import { mensajeError } from '../../pages/metodos/utilidadesMetodosIA';
import { claseTono, tonoDeMateria } from '../../utils/tonos';
import type { DatoAgenda, MetodoRecomendable, OpcionDePlan, RecomendacionPlan, SesionDelPlan } from '../../types/chatIA';
import type { Materia } from '../../types/sesionesEstudio';
import { AvisoDatosIA } from '../ia/avisoDatosIA';
import type { HorarioCursado } from '../../types/horarios';

interface Props {
  usuarioId: number;
  datosAgenda: DatoAgenda[]; // los que eligió compartir en el chat
  onCerrar: () => void;
}

type Paso = 'pedir' | 'pensando' | 'plan' | 'creando';

// Una fila editable del plan elegido.
interface Fila {
  clave: number;
  incluir: boolean;
  nombre: string;
  idMateria: number;
  dia: string; // AAAA-MM-DD
  hora: string; // HH:MM
  duracion: number;
  idsMetodos: number[];
  objetivos: string[];
}

const ICONOS: LucideIcon[] = [Zap, Scale, Feather];
const MAX_ARCHIVOS = 20;

const dos = (n: number) => String(n).padStart(2, '0');
const horas = (minutos: number) => (minutos >= 60 ? `${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ''}` : `${minutos} min`);
const cantidadSesiones = (n: number) => `${n} ${n === 1 ? 'sesión' : 'sesiones'}`;
const fechaLarga = (dia: string) => new Date(`${dia}T00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'numeric' });

function aFilas(sesiones: SesionDelPlan[]): Fila[] {
  return sesiones.map((s, i) => {
    const f = new Date(s.inicio);
    return {
      clave: i,
      incluir: true,
      nombre: s.nombre,
      idMateria: s.idMateria,
      dia: `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`,
      hora: `${dos(f.getHours())}:${dos(f.getMinutes())}`,
      duracion: s.duracion,
      idsMetodos: s.idsMetodos,
      objetivos: s.objetivos,
    };
  });
}

// Planificador: lo que querés preparar (materia, fecha y material) → la IA propone hasta 3 planes →
// elegís uno y lo editás en la misma pantalla → se crean las sesiones.
// Mientras la IA piensa, el modal pasa a un cartel al costado y se puede seguir navegando.
// Los métodos que la IA puede recomendar: los de material con IA se generan desde el plan.
const METODO: Record<MetodoRecomendable, { nombre: string; icono: LucideIcon; generable: boolean }> = {
  flashcards: { nombre: 'Flashcards', icono: BookOpen, generable: true },
  cuestionario: { nombre: 'Cuestionario', icono: ClipboardList, generable: true },
  resumen: { nombre: 'Resumen', icono: ScrollText, generable: true },
  mapaMental: { nombre: 'Mapa mental', icono: Brain, generable: true },
  repeticion: { nombre: 'Repetición espaciada', icono: RotateCcw, generable: false },
  pomodoro: { nombre: 'Pomodoro', icono: Timer, generable: false },
};

export function ModalPlanEstudio({ usuarioId, datosAgenda, onCerrar }: Props) {
  const navigate = useNavigate();
  const avisos = usarAvisos();
  const [paso, setPaso] = useState<Paso>('pedir');
  const [pedido, setPedido] = useState('');
  const [hasta, setHasta] = useState('');
  const [idMateria, setIdMateria] = useState<number | ''>('');
  const [idsArchivos, setIdsArchivos] = useState<number[]>([]);
  const material = usarArchivosMaterial(true);
  const [opciones, setOpciones] = useState<OpcionDePlan[]>([]);
  const [elegida, setElegida] = useState(0);
  // Lo editado de cada opción se guarda aparte: al cambiar de opción y volver, sigue como lo dejaste.
  const [filasPorOpcion, setFilasPorOpcion] = useState<Fila[][]>([]);
  const [materias, setMaterias] = useState<Materia[]>([]);
  const [horarios, setHorarios] = useState<HorarioCursado[]>([]);
  const [error, setError] = useState<string | null>(null);
  const trabajoId = useRef<string | null>(null);
  const proveedor = useRef('gptMini');
  // Según lo que hay que estudiar, qué métodos convienen (los de material se generan desde acá).
  const [recomendacion, setRecomendacion] = useState<RecomendacionPlan | null>(null);
  const { abrir } = usarSegundoPlano();
  // Lo que se generó desde el plan: se conecta a las sesiones que se creen (el mazo y los mapas o cuestionarios).
  const [generados, setGenerados] = useState<{ idDeck: number | null; materiales: { id: number; tipo: MetodoRecomendable; titulo: string }[] }>(
    { idDeck: null, materiales: [] },
  ); // quién armó el plan (se muestra en el historial)

  useEffect(() => {
    window.api.listarOpcionesSesionEstudio(usuarioId).then((o) => setMaterias(o.materias)).catch(() => setMaterias([]));
    window.api.listarHorarios({ usuarioId }).then(setHorarios).catch(() => setHorarios([]));
  }, [usuarioId]);

  // Si se cierra mientras la IA piensa, se cancela el pedido.
  useEffect(() => () => {
    if (trabajoId.current) void window.api.cancelar(trabajoId.current).catch(() => {});
  }, []);

  const materiaDe = (id: number | '') => materias.find((m) => m.idMateria === id);
  const tonoDe = (id: number) => tonoDeMateria(materiaDe(id)?.nombre ?? '', horarios);

  // Al elegir la materia se tildan los archivos de sus carpetas (Material → "Asociar a materia"). Se pueden cambiar.
  const elegirMateria = (valor: string) => {
    const id = valor ? Number(valor) : '';
    setIdMateria(id);
    if (id === '') return;
    window.api.archivosDeMateriaPlan({ idMateria: id }).then((ids) => setIdsArchivos(ids.slice(0, MAX_ARCHIVOS))).catch(() => {});
  };

  const proponer = async () => {
    const id = crypto.randomUUID();
    trabajoId.current = id;
    setError(null);
    setPaso('pensando');
    try {
      const r = await window.api.proponerPlanEstudio({
        trabajoId: id,
        pedido: pedido.trim(),
        ...(hasta ? { hasta: new Date(`${hasta}T00:00`).toISOString() } : {}),
        ...(idMateria !== '' ? { idMateria } : {}),
        idsArchivos,
        datosAgenda,
      });
      if (!r.ok) {
        setPaso(opciones.length ? 'plan' : 'pedir');
        return;
      }
      setOpciones(r.opciones);
      setRecomendacion(r.recomendacion);
      proveedor.current = r.proveedor;
      setFilasPorOpcion(r.opciones.map((o) => aFilas(o.sesiones)));
      setElegida(0);
      setPaso('plan');
    } catch (e) {
      setError(mensajeError(e, 'No se pudo armar el plan.'));
      setPaso(opciones.length ? 'plan' : 'pedir');
    } finally {
      trabajoId.current = null;
    }
  };

  const filas = filasPorOpcion[elegida] ?? [];
  const setFilas = (cambiar: (actuales: Fila[]) => Fila[]) =>
    setFilasPorOpcion((todas) => todas.map((f, i) => (i === elegida ? cambiar(f) : f)));
  const cambiar = (clave: number, cambios: Partial<Fila>) =>
    setFilas((actuales) => actuales.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)));

  const agregar = () => setFilas((actuales) => {
    const ultima = actuales[actuales.length - 1];
    const manana = new Date(Date.now() + 86_400_000);
    return [...actuales, {
      clave: Math.max(-1, ...actuales.map((f) => f.clave)) + 1,
      incluir: true,
      nombre: 'Repaso',
      idMateria: ultima?.idMateria ?? (idMateria !== '' ? idMateria : materias[0]?.idMateria ?? 0),
      dia: ultima?.dia ?? `${manana.getFullYear()}-${dos(manana.getMonth() + 1)}-${dos(manana.getDate())}`,
      hora: ultima?.hora ?? '18:00',
      duracion: 60,
      idsMetodos: [],
      objetivos: [],
    }];
  });

  const aCrear = filas.filter((f) => f.incluir);
  const invalidas = aCrear.filter((f) => !f.nombre.trim() || !f.idMateria || !f.dia || !f.hora || f.duracion < 1 || f.duracion > 720);

  const crear = async () => {
    // Bienestar: si algún día del plan pasa de 6 u 8 horas planificadas, se recomienda repartir (se puede crear igual).
    const recomendaciones = await window.api
      .avisoBienestarAlPlanificar({
        usuarioId,
        sesiones: aCrear.map((f) => ({ fecha: new Date(`${f.dia}T${f.hora}`).toISOString(), duracion: f.duracion })),
      })
      .catch(() => [] as string[]);
    if (recomendaciones.length && !(await avisos.confirmar(recomendaciones.join('\n\n'), { titulo: 'Recomendación de bienestar', textoConfirmar: 'Crear igual' }))) {
      return;
    }
    setPaso('creando');
    setError(null);
    let creadas = 0;
    const fallidas: number[] = [];
    const motivos: string[] = [];
    for (const f of aCrear) {
      try {
        await window.api.crearSesionEstudio({
          usuarioId,
          nombre: f.nombre.trim().slice(0, 100),
          idMateria: f.idMateria,
          idsMetodosEstudio: f.idsMetodos,
          duracion: f.duracion,
          pomodoroMin: 35,
          descansoCortoMin: 10,
          descansoLargoMin: 15,
          fechaProgramada: new Date(`${f.dia}T${f.hora}`).toISOString(),
          recibirNotificacion: false,
          metas: f.objetivos,
          // Lo generado desde el plan queda conectado a cada sesión (se ve en su pantalla).
          idDeck: generados.idDeck,
          idsMaterialIA: generados.materiales.map((m) => m.id),
        });
        creadas++;
      } catch (e) {
        fallidas.push(f.clave);
        motivos.push(`${f.nombre}: ${mensajeError(e, 'no se pudo crear')}`);
      }
    }
    if (fallidas.length === 0) {
      avisos.exito(creadas === 1 ? 'Se creó la sesión de estudio.' : `Se crearon ${creadas} sesiones de estudio.`);
      // Queda en el historial del chat para volver a verlo. Si falla, las sesiones ya están creadas igual.
      await window.api.guardarPlanEnHistorial(planParaHistorial(aCrear)).catch(() => {});
      onCerrar();
      navigate('/sesiones');
      return;
    }
    // Las que se crearon ya no se muestran; quedan las que fallaron para corregirlas.
    setFilas((actuales) => actuales.filter((f) => !f.incluir || fallidas.includes(f.clave)));
    setError(`${creadas ? `Se crearon ${creadas}. ` : ''}No se pudieron crear: ${motivos.join(' · ')}`);
    setPaso('plan');
  };

  // Generar lo recomendado con el material elegido (en segundo plano: el plan sigue abierto).
  const archivoElegido = material.archivos.find((a) => idsArchivos.includes(a.id) && /^(pdf|docx)$/i.test(a.extension ?? ''));
  const generar = (metodo: MetodoRecomendable) => {
    const listo = () => avisarGuardadoIA();
    if (metodo === 'flashcards') {
      abrir('plan-flashcards', (cerrar) => (
        <ModalFlashcardsIA
          idArchivoInicial={archivoElegido?.id}
          onCerrar={cerrar}
          onGuardado={(idDeck) => {
            setGenerados((g) => ({ ...g, idDeck }));
            listo();
          }}
        />
      ));
    } else if (metodo === 'resumen') {
      abrir('plan-resumen', (cerrar) => <ModalResumenIA onCerrar={cerrar} onGuardado={listo} />);
    } else if ((metodo === 'cuestionario' || metodo === 'mapaMental') && archivoElegido) {
      abrir(`plan-${metodo}-${archivoElegido.id}`, (cerrar) => (
        <GenerarConIA
          archivo={{ id: archivoElegido.id, nombre: archivoElegido.nombre, extension: archivoElegido.extension ?? null }}
          tipoFijo={metodo}
          onGuardado={(m) =>
            setGenerados((g) => ({ ...g, materiales: [...g.materiales, { id: m.idMaterialIA, tipo: metodo, titulo: m.titulo }] }))
          }
          onCerrar={() => {
            cerrar();
            listo();
          }}
        />
      ));
    }
  };

  // El plan creado, en texto, para el historial del chat.
  const planParaHistorial = (creadas: Fila[]) => {
    const opcion = opciones[elegida];
    const materia = materiaDe(idMateria)?.nombre;
    const ordenadas = [...creadas].sort((a, b) => `${a.dia}${a.hora}`.localeCompare(`${b.dia}${b.hora}`));
    const lineas = [opcion ? `${opcion.titulo}: ${opcion.enfoque}` : 'Plan de estudio', ''];
    for (const f of ordenadas) {
      lineas.push(`• ${fechaLarga(f.dia)}, ${f.hora} · ${horas(f.duracion)} — ${f.nombre} (${materiaDe(f.idMateria)?.nombre ?? 'sin materia'})`);
      for (const objetivo of f.objetivos) lineas.push(`   - ${objetivo}`);
    }
    lineas.push('', `Se crearon ${cantidadSesiones(creadas.length)} en Sesiones de estudio.`);
    return {
      titulo: `Plan de estudio: ${materia ?? pedido.trim()}`,
      pedido: [
        `Armar plan de estudio${materia ? ` de ${materia}` : ''}${hasta ? ` hasta el ${new Date(`${hasta}T00:00`).toLocaleDateString('es-AR')}` : ''}`,
        pedido.trim(),
      ].filter(Boolean).join('\n'),
      plan: lineas.join('\n'),
      proveedor: proveedor.current,
    };
  };

  const cerrar = () => {
    if (trabajoId.current) void window.api.cancelar(trabajoId.current);
    onCerrar();
  };

  const materiaElegida = materiaDe(idMateria);
  const resumen = [
    pedido.trim() || 'Plan de estudio',
    materiaElegida?.nombre,
    hasta && `hasta el ${fechaLarga(hasta)}`,
    idsArchivos.length ? `${idsArchivos.length} ${idsArchivos.length === 1 ? 'archivo' : 'archivos'} de Material` : null,
    datosAgenda.length ? 'tus clases, eventos y sesiones' : 'sin tu agenda',
  ].filter(Boolean).join(' · ');

  return (
    <VentanaIA
      generando={paso === 'pensando'}
      listo={paso === 'plan'}
      que="los planes de estudio"
      mensaje="Armando planes de estudio"
      detalle={materiaElegida ? `${materiaElegida.nombre} · puede tardar un poco` : 'Puede tardar un poco'}
      onCancelar={cerrar}
    >
      <div className="visor-overlay">
        <div className="ia-modal plan-ia" role="dialog" aria-modal="true" aria-label="Armar plan de estudio">
          <header className="plan-ia__cabecera">
            {paso === 'plan' || paso === 'creando' ? (
              <button type="button" className="plan-ia__boton plan-ia__boton--suave" onClick={() => setPaso('pedir')} disabled={paso === 'creando'}>
                <ArrowLeft size={16} aria-hidden="true" /> Volver
              </button>
            ) : <span />}
            <h3 className="plan-ia__titulo"><Sparkles size={20} aria-hidden="true" /> Armar plan de estudio</h3>
            <button type="button" className="plan-ia__boton plan-ia__boton--suave" onClick={cerrar} disabled={paso === 'creando'}>
              <X size={16} aria-hidden="true" /> Cerrar
            </button>
          </header>

          {error && <CartelError mensaje={error} titulo="Algo no salió" onCerrar={() => setError(null)} />}

          {paso === 'pedir' && (
            <div className="plan-ia__cuerpo plan-ia__pedir">
              <section className="plan-ia__bloque">
                <label className="plan-ia__etiqueta" htmlFor="plan-pedido"><Target size={16} aria-hidden="true" /> ¿Qué querés preparar?</label>
                <textarea
                  id="plan-pedido"
                  className="plan-ia__campo"
                  rows={3}
                  maxLength={2000}
                  autoFocus
                  value={pedido}
                  onChange={(e) => setPedido(e.target.value)}
                  placeholder="Ej.: el parcial de Probabilidad, unidades 1 a 3. Puedo estudiar a la tarde, no los domingos."
                />
                <div className="plan-ia__dos">
                  <div>
                    <label className="plan-ia__etiqueta" htmlFor="plan-materia">Materia</label>
                    <select id="plan-materia" className="plan-ia__campo" value={idMateria} onChange={(e) => elegirMateria(e.target.value)}>
                      <option value="">Que la IA decida</option>
                      {materias.map((m) => <option key={m.idMateria} value={m.idMateria}>{m.nombre}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="plan-ia__etiqueta" htmlFor="plan-hasta"><CalendarDays size={16} aria-hidden="true" /> Fecha del parcial o entrega</label>
                    <input id="plan-hasta" type="date" className="plan-ia__campo" value={hasta} onChange={(e) => setHasta(e.target.value)} />
                  </div>
                </div>
              </section>

              <section className="plan-ia__bloque">
                <span className="plan-ia__etiqueta"><FolderOpen size={16} aria-hidden="true" /> Material (opcional)</span>
                <p className="plan-ia__nota">
                  Tildá una carpeta entera o archivos sueltos: la IA ve sus temas para repartirlos en las sesiones y recomendarte cómo estudiarlos.
                  {idsArchivos.length > 0 && <strong> Elegiste {idsArchivos.length}.</strong>}
                </p>
                <SelectorMateriales
                  archivos={material.archivos}
                  seleccionados={idsArchivos}
                  onCambiar={(ids) => setIdsArchivos(ids.slice(0, MAX_ARCHIVOS))}
                  cargando={material.cargando}
                />
              </section>

              <AvisoDatosIA que="tu pedido, tus datos y los temas del material" />
              <footer className="plan-ia__pie">
                <p className="plan-ia__nota">
                  {datosAgenda.length
                    ? 'La IA usa los datos que elegiste en el chat para no pisar tus clases y eventos.'
                    : 'La IA no ve tu agenda (la elegís en el chat): puede proponer horarios que se pisen con tus clases.'}
                </p>
                {opciones.length > 0 && (
                  <button type="button" className="plan-ia__boton plan-ia__boton--suave" onClick={() => setPaso('plan')}>
                    Ver los planes de antes
                  </button>
                )}
                <button type="button" className="plan-ia__boton plan-ia__boton--principal" disabled={pedido.trim().length < 3} onClick={() => void proponer()}>
                  <Sparkles size={16} aria-hidden="true" /> Proponer planes
                </button>
              </footer>
            </div>
          )}

          {(paso === 'plan' || paso === 'creando') && (
            <div className="plan-ia__cuerpo">
              <div className="plan-ia__resumen"><Target size={16} aria-hidden="true" /> {resumen}</div>

              {recomendacion && (
                <section className="plan-ia__historial" aria-label="Métodos recomendados">
                  <p className="plan-ia__historial-lectura">
                    <Lightbulb size={16} aria-hidden="true" /> <span><strong>Cómo conviene estudiarlo:</strong> {recomendacion.lectura}</span>
                  </p>
                  <ul className="plan-ia__metodos">
                    {recomendacion.metodos.map(({ metodo, porque }) => {
                      const m = METODO[metodo];
                      const necesitaArchivo = (metodo === 'cuestionario' || metodo === 'mapaMental') && !archivoElegido;
                      return (
                        <li key={metodo} className="plan-ia__metodo">
                          <span className="plan-ia__metodo-icono"><m.icono size={17} aria-hidden="true" /></span>
                          <div>
                            <strong>{m.nombre}</strong>
                            <p>{porque}</p>
                          </div>
                          {m.generable ? (
                            <button
                              type="button"
                              className="plan-ia__boton plan-ia__boton--suave"
                              disabled={necesitaArchivo}
                              title={necesitaArchivo ? 'Elegí un PDF o Word en "Material" (Volver) para generarlo.' : undefined}
                              onClick={() => generar(metodo)}
                            >
                              <Sparkles size={15} aria-hidden="true" /> Generar
                            </button>
                          ) : metodo === 'repeticion' ? (
                            <button type="button" className="plan-ia__boton plan-ia__boton--suave" onClick={() => navigate('/repeticion-espaciada')}>
                              Configurar repasos
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {(generados.idDeck !== null || generados.materiales.length > 0) && (
                    <p className="plan-ia__nota">
                      Generado: {[generados.idDeck !== null ? 'mazo de flashcards' : null, ...generados.materiales.map((m) => `${METODO[m.tipo].nombre.toLowerCase()} "${m.titulo}"`)]
                        .filter(Boolean)
                        .join(', ')}
                      . Se va a conectar a las sesiones que crees.
                    </p>
                  )}
                </section>
              )}

              <div className="plan-ia__opciones" role="radiogroup" aria-label="Planes propuestos">
                {opciones.map((o, i) => {
                  const Icono = ICONOS[i % ICONOS.length];
                  const lista = filasPorOpcion[i] ?? [];
                  const total = lista.filter((f) => f.incluir).reduce((a, f) => a + f.duracion, 0);
                  return (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={elegida === i}
                      className={`plan-ia__opcion plan-ia__opcion--${i}${elegida === i ? ' plan-ia__opcion--elegida' : ''}`}
                      onClick={() => setElegida(i)}
                    >
                      <span className="plan-ia__opcion-cabecera">
                        <span className="plan-ia__opcion-icono" aria-hidden="true"><Icono size={18} /></span>
                        <strong>{o.titulo}</strong>
                        {elegida === i && <span className="plan-ia__chip">Elegido</span>}
                      </span>
                      <span className="plan-ia__resumen-opcion">{cantidadSesiones(lista.filter((f) => f.incluir).length)} · {horas(total)}</span>
                      <span className="plan-ia__enfoque">{o.enfoque}</span>
                    </button>
                  );
                })}
              </div>

              <section className="plan-ia__tabla-bloque">
                <h4 className="plan-ia__subtitulo">Plan {opciones[elegida]?.titulo.toLowerCase()} · revisalo antes de crearlo</h4>
                <div className="plan-ia__tabla" role="table" aria-label="Sesiones del plan">
                  <div className="plan-ia__fila plan-ia__fila--cabecera" role="row">
                    <span role="columnheader" aria-label="Crear" />
                    <span role="columnheader">Día</span>
                    <span role="columnheader">Hora</span>
                    <span role="columnheader">Tema</span>
                    <span role="columnheader">Materia</span>
                    <span role="columnheader">Min</span>
                    <span role="columnheader" aria-label="Quitar" />
                  </div>
                  {filas.map((f) => (
                    <div key={f.clave} className={`plan-ia__fila ${claseTono(tonoDe(f.idMateria))}${f.incluir ? '' : ' plan-ia__fila--fuera'}`} role="row">
                      <input type="checkbox" checked={f.incluir} onChange={(e) => cambiar(f.clave, { incluir: e.target.checked })} aria-label={`Crear ${f.nombre}`} />
                      <input type="date" value={f.dia} onChange={(e) => cambiar(f.clave, { dia: e.target.value })} aria-label="Día" />
                      <input type="time" value={f.hora} onChange={(e) => cambiar(f.clave, { hora: e.target.value })} aria-label="Hora" />
                      <div className="plan-ia__tema">
                        <input value={f.nombre} maxLength={100} onChange={(e) => cambiar(f.clave, { nombre: e.target.value })} aria-label="Tema de la sesión" />
                        {f.objetivos.length > 0 && <small title={f.objetivos.join(' · ')}>{f.objetivos[0]}{f.objetivos.length > 1 ? ` y ${f.objetivos.length - 1} más` : ''}</small>}
                      </div>
                      <select value={f.idMateria} onChange={(e) => cambiar(f.clave, { idMateria: Number(e.target.value) })} aria-label="Materia">
                        {!materias.some((m) => m.idMateria === f.idMateria) && <option value={f.idMateria}>—</option>}
                        {materias.map((m) => <option key={m.idMateria} value={m.idMateria}>{m.nombre}</option>)}
                      </select>
                      <input type="number" min={1} max={720} step={5} value={f.duracion}
                        onChange={(e) => cambiar(f.clave, { duracion: Number(e.target.value) || 0 })} aria-label="Duración en minutos" />
                      <button type="button" className="plan-ia__quitar" onClick={() => setFilas((a) => a.filter((x) => x.clave !== f.clave))} aria-label={`Quitar ${f.nombre}`}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <footer className="plan-ia__pie">
                <button type="button" className="plan-ia__boton plan-ia__boton--suave" onClick={agregar}><Plus size={16} aria-hidden="true" /> Agregar sesión</button>
                <span className="plan-ia__espacio" />
                <button type="button" className="plan-ia__boton plan-ia__boton--suave" onClick={() => void proponer()} disabled={paso === 'creando'}>
                  <RefreshCw size={16} aria-hidden="true" /> Pedir otras opciones
                </button>
                <button type="button" className="plan-ia__boton plan-ia__boton--principal" disabled={paso === 'creando' || aCrear.length === 0 || invalidas.length > 0} onClick={() => void crear()}>
                  {paso === 'creando' ? 'Creando…' : `Crear ${aCrear.length} ${aCrear.length === 1 ? 'sesión' : 'sesiones'}`}
                </button>
              </footer>
            </div>
          )}
        </div>
      </div>
    </VentanaIA>
  );
}
