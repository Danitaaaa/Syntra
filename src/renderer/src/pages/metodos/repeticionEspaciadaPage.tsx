import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Check, ChevronRight, FileText, Layers3, Pause, Play } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PlantillaLayout } from '../plantillaLayout/plantillaLayout';
import { Button } from '../../components/ui/button/button';
import { CartelError } from '../../components/comunes/cartelError';
import type { FlashcardPendiente, RepeticionMaterial } from '../../types/flashcards';
import { TextoConFormulas } from '../../components/comunes/textoConFormulas';
import type { Nodo } from '../../types/nodo';
import styles from '../../styles/metodos.module.css';

type Pestaña = 'flashcards' | 'material';
type CarpetaRuta = { id: number; nombre: string };

function fechaDeVencimiento(fecha: string | Date): string {
  const vencimiento = new Date(fecha);
  const hoy = new Date();
  vencimiento.setHours(0, 0, 0, 0);
  hoy.setHours(0, 0, 0, 0);
  return vencimiento.getTime() === hoy.getTime()
    ? 'Vence hoy'
    : `Vencía el ${vencimiento.toLocaleDateString()}`;
}

// "AAAA-MM-DD" en hora local (el input de fecha usa ese formato).
function aTexto(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}
const hoyTexto = () => aTexto(new Date());
const enDias = (dias: number) => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return aTexto(fecha);
};
const diaCorto = (fecha: string | Date) => new Date(fecha).toLocaleDateString();
const vence = (fecha: string | Date) => aTexto(new Date(fecha)) <= hoyTexto();

export function RepeticionEspaciadaPage() {
  const navigate = useNavigate();
  const [pestaña, setPestaña] = useState<Pestaña>('flashcards');
  const [repasos, setRepasos] = useState<FlashcardPendiente[]>([]);
  const [programados, setProgramados] = useState<RepeticionMaterial[]>([]);
  const [carpetas, setCarpetas] = useState<Nodo[]>([]);
  const [archivos, setArchivos] = useState<Nodo[]>([]);
  const [ruta, setRuta] = useState<CarpetaRuta[]>([{ id: 1, nombre: 'Material de estudio' }]);
  const [intervalos, setIntervalos] = useState<Record<number, 1 | 3 | 7 | 14>>({});
  // Fecha elegida por material (clave "m12"): el primer repaso o desde cuándo volver a repasar.
  const [fechas, setFechas] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState<number | null>(null);
  const [error, setError] = useState('');
  const usuarioId = Number(localStorage.getItem('usuarioId'));
  const carpetaActual = ruta[ruta.length - 1];

  const cargarDatos = useCallback(async () => {
    try {
      setError('');
      const [listaRepasos, listaProgramados] = await Promise.all([
        window.api.listarFlashcardsPendientes(usuarioId),
        window.api.listarRepeticionesMaterial(usuarioId),
      ]);
      setRepasos(listaRepasos);
      setProgramados(listaProgramados);
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudieron cargar los repasos.');
    } finally {
      setCargando(false);
    }
  }, [usuarioId]);

  const cargarCarpetas = useCallback(async () => {
    try {
      const contenido = await window.api.listarContenido({
        idPadre: carpetaActual.id,
        ordenarPor: 'nombre',
        direccion: 'ASC',
      });
      setCarpetas(contenido.filter((nodo) => nodo.tipo === 'carpeta'));
      setArchivos(contenido.filter((nodo) => nodo.tipo === 'archivo'));
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo cargar el material.');
    }
  }, [carpetaActual.id]);

  useEffect(() => {
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      setError('No se encontró una sesión válida. Volvé a iniciar sesión.');
      setCargando(false);
      return;
    }
    void cargarDatos();
  }, [cargarDatos, usuarioId]);

  useEffect(() => {
    if (pestaña === 'material') void cargarCarpetas();
  }, [cargarCarpetas, pestaña]);

  async function habilitarRepeticion(nodoId: number) {
    try {
      setGuardando(nodoId);
      setError('');
      const actual = programados.find((item) => item.nodoId === nodoId);
      const guardado = await window.api.guardarRepeticionMaterial({
        usuarioId,
        nodoId,
        intervaloDias: intervalos[nodoId] ?? (actual?.intervaloDias as 1 | 3 | 7 | 14 | undefined) ?? 7,
        ...(fechas[`m${nodoId}`] ? { proximaRevision: fechas[`m${nodoId}`] } : {}),
      });
      setProgramados((actuales) => [
        guardado,
        ...actuales.filter((item) => item.nodoId !== nodoId),
      ]);
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo habilitar la repetición.');
    } finally {
      setGuardando(null);
    }
  }

  // Pausar (ya se aprobó) o volver a repasar desde el día elegido (por ejemplo, un recuperatorio).
  // Los mazos se pausan desde Flashcards.
  async function pausar(tipo: 'material', id: number, pausado: boolean) {
    const clave = `m${id}`;
    try {
      setGuardando(id);
      setError('');
      await window.api.pausarRepaso({
        usuarioId,
        tipo,
        id,
        pausado,
        ...(!pausado ? { proximaRevision: fechas[clave] ?? hoyTexto() } : {}),
      });
      await cargarDatos();
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo cambiar el repaso.');
    } finally {
      setGuardando(null);
    }
  }

  async function yaLoRepase(nodoId: number) {
    try {
      setGuardando(nodoId);
      setError('');
      await window.api.marcarMaterialRepasado({ usuarioId, nodoId });
      await cargarDatos();
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo marcar como repasado.');
    } finally {
      setGuardando(null);
    }
  }

  const campoFecha = (clave: string, valor: string, etiqueta: string) => (
    <input
      type="date"
      className={styles.fechaRepaso}
      aria-label={etiqueta}
      title={etiqueta}
      min={hoyTexto()}
      value={fechas[clave] ?? valor}
      onChange={(e) => setFechas((actuales) => ({ ...actuales, [clave]: e.target.value }))}
    />
  );

  const materialHoy = programados.filter((item) => !item.pausada && vence(item.proximaRevision));

  return (
    <PlantillaLayout titulo="Repetición Espaciada" idActivo="metodos" usuario={{ nombre: 'Usuario' }}>
      <section className={styles.page}>
        <Link className={styles.backLink} to="/metodos"><ArrowLeft size={17} /> Métodos de estudio</Link>
        <div className={styles.tabs} role="tablist" aria-label="Contenido para repasar">
          <button type="button" role="tab" aria-selected={pestaña === 'flashcards'} className={pestaña === 'flashcards' ? styles.activeTab : ''} onClick={() => setPestaña('flashcards')}>Flashcards</button>
          <button type="button" role="tab" aria-selected={pestaña === 'material'} className={pestaña === 'material' ? styles.activeTab : ''} onClick={() => setPestaña('material')}>Material</button>
        </div>

        {error && <CartelError mensaje={error} onCerrar={() => setError('')} onReintentar={() => {
          if (pestaña === 'material') void cargarCarpetas();
          else void cargarDatos();
        }} />}

        {pestaña === 'flashcards' ? (
          <section role="tabpanel" className={styles.reviewPanel}>
            <div className={styles.panelHeading}>
              <div><h2>Repasar hoy</h2><p>Tarjetas que ya están listas para volver a estudiar.</p></div>
              <span className={styles.countBadge}>{repasos.length}</span>
            </div>
            {cargando ? <p className={styles.emptyText} role="status">Cargando repasos…</p> : repasos.length ? (
              <div className={styles.reviewList}>
                {repasos.map((tarjeta) => (
                  <article className={styles.reviewItem} key={tarjeta.idFlashcard}>
                    <span className={styles.reviewIcon}><BookOpen size={19} /></span>
                    <div className={styles.reviewText}>
                      <strong>{tarjeta.nombreDeck}</strong>
                      <span><TextoConFormulas texto={tarjeta.pregunta} /></span>
                      <small>{fechaDeVencimiento(tarjeta.proximaRevision)}</small>
                    </div>
                    <Button variant="secondary" onClick={() => navigate(`/flashcards/${tarjeta.deckId}/estudiar`)}>Estudiar</Button>
                  </article>
                ))}
              </div>
            ) : <p className={styles.emptyText}>No tenés flashcards pendientes. ¡Buen trabajo!</p>}

            <p className={styles.emptyText}>Para pausar o volver a repasar un mazo, entrá a Flashcards.</p>
          </section>
        ) : (
          <section role="tabpanel" className={styles.reviewPanel}>
            {materialHoy.length > 0 && (
              <>
                <div className={styles.panelHeading}>
                  <div><h2>Repasar hoy</h2><p>Cuando lo repases, marcalo: el próximo repaso pasa al intervalo que elegiste.</p></div>
                  <span className={styles.countBadge}>{materialHoy.length}</span>
                </div>
                <div className={styles.reviewList}>
                  {materialHoy.map((item) => (
                    <article className={styles.reviewItem} key={`hoy-${item.nodoId}`}>
                      <span className={styles.reviewIcon}><Layers3 size={19} /></span>
                      <div className={styles.reviewText}>
                        <strong>{item.nombre}</strong>
                        <small>{fechaDeVencimiento(item.proximaRevision)} · cada {item.intervaloDias} {item.intervaloDias === 1 ? 'día' : 'días'}</small>
                      </div>
                      <Button variant="secondary" disabled={guardando === item.nodoId} onClick={() => void yaLoRepase(item.nodoId)}>
                        <Check size={15} aria-hidden="true" /> Ya lo repasé
                      </Button>
                    </article>
                  ))}
                </div>
              </>
            )}
            <div className={`${styles.panelHeading}${materialHoy.length ? ` ${styles.panelHeadingSeparado}` : ''}`}>
              <div><h2>Elegí una unidad</h2><p>Habilitá repasos para tus carpetas de material, elegí el día del primer repaso y pausalos cuando ya no los necesites.</p></div>
            </div>
            <nav className={styles.breadcrumb} aria-label="Ubicación del material">
              {ruta.map((carpeta, indice) => (
                <button type="button" key={carpeta.id} onClick={() => setRuta(ruta.slice(0, indice + 1))}>
                  {indice > 0 && <ChevronRight size={15} />}{carpeta.nombre}
                </button>
              ))}
            </nav>
            {carpetas.length || archivos.length ? (
              <div className={styles.materialList}>
                {carpetas.map((carpeta) => {
                  const actual = programados.find((item) => item.nodoId === carpeta.id);
                  return (
                    <article className={styles.materialItem} key={carpeta.id}>
                      <button
                        type="button"
                        className={styles.folderName}
                        onClick={() => setRuta((actualRuta) => [...actualRuta, { id: carpeta.id, nombre: carpeta.nombre }])}
                      >
                        <Layers3 size={19} /><span>{carpeta.nombre}</span><ChevronRight size={17} />
                      </button>
                      <div className={styles.scheduleControls}>
                        <label htmlFor={`interval-${carpeta.id}`}>Repasar cada</label>
                        <select
                          id={`interval-${carpeta.id}`}
                          value={intervalos[carpeta.id] ?? actual?.intervaloDias ?? 7}
                          onChange={(evento) => setIntervalos((valores) => ({
                            ...valores,
                            [carpeta.id]: Number(evento.target.value) as 1 | 3 | 7 | 14,
                          }))}
                        >
                          <option value={1}>1 día</option>
                          <option value={3}>3 días</option>
                          <option value={7}>7 días</option>
                          <option value={14}>14 días</option>
                        </select>
                        {actual?.pausada ? (
                          <>
                            <label>desde</label>
                            {campoFecha(`m${carpeta.id}`, hoyTexto(), `Volver a repasar ${carpeta.nombre} desde`)}
                            <Button variant="secondary" disabled={guardando === carpeta.id} onClick={() => void pausar('material', carpeta.id, false)}>
                              <Play size={15} aria-hidden="true" /> Volver a repasar
                            </Button>
                          </>
                        ) : (
                          <>
                            <label>{actual ? 'próximo' : 'empezando'}</label>
                            {campoFecha(
                              `m${carpeta.id}`,
                              actual ? aTexto(new Date(actual.proximaRevision)) : enDias(intervalos[carpeta.id] ?? 7),
                              `Primer repaso de ${carpeta.nombre}`,
                            )}
                            <Button variant="secondary" disabled={guardando === carpeta.id} onClick={() => void habilitarRepeticion(carpeta.id)}>
                              {guardando === carpeta.id ? 'Guardando…' : actual ? 'Actualizar' : 'Habilitar repetición'}
                            </Button>
                            {actual && (
                              <Button variant="secondary" disabled={guardando === carpeta.id} onClick={() => void pausar('material', carpeta.id, true)}>
                                <Pause size={15} aria-hidden="true" /> Pausar
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                      {actual && (
                        <small className={styles.nextReview}>
                          {actual.pausada
                            ? 'Repaso pausado: no aparece en los correos ni en el calendario.'
                            : `Próximo repaso: ${diaCorto(actual.proximaRevision)}`}
                        </small>
                      )}
                    </article>
                  );
                })}
                {archivos.map((archivo) => (
                  <article className={`${styles.materialItem} ${styles.fileItem}`} key={`archivo-${archivo.id}`}>
                    <span className={styles.folderName}>
                      <FileText size={19} /><span>{archivo.nombre}</span>
                    </span>
                    <small className={styles.nextReview}>Se repasa junto con la carpeta</small>
                  </article>
                ))}
              </div>
            ) : (
              <p className={styles.emptyText}>{cargando ? 'Cargando material…' : 'No hay material en esta ubicación.'}</p>
            )}
          </section>
        )}
      </section>
    </PlantillaLayout>
  );
}