import path from 'node:path';
import crypto from 'node:crypto';
import { ItemsParaCalendario } from '../logicaPersistente/gestionDeCalendarioGoogle/itemsParaCalendario';
import { AplicarCambiosDeGoogle } from '../logicaPersistente/gestionDeCalendarioGoogle/aplicarCambiosDeGoogle';
import { GRUPOS_CALENDARIO, type CambioTraido, type GrupoCalendario } from '../logicaPersistente/gestionDeCalendarioGoogle/entidades';
import { OAuthDrive, SCOPE_CALENDAR, SCOPE_CALENDAR_LECTURA, ErrorSinPermiso, conCuenta, type CredencialesOAuth } from '../logicaNoPersistente/drive/oauthDrive';
import { AlmacenTokensDrive, type Cifrador } from '../logicaNoPersistente/drive/almacenTokensDrive';
import { ClienteCalendar, ErrorCalendar, type CalendarioDeGoogle, type EventoExistente } from '../logicaNoPersistente/calendarioGoogle/clienteCalendar';
import { cambiosEnGoogle, idGoogle, sincronizarCalendario, type ResultadoSincronizacion } from '../logicaNoPersistente/calendarioGoogle/sincronizarCalendario';
import { ConfigsCalendario, type ConfigCalendario } from '../logicaNoPersistente/calendarioGoogle/configCalendario';
import { colorDeCadaCalendario, colorearComoSyntra, type ColoresSyntra } from '../logicaNoPersistente/calendarioGoogle/coloresGoogle';
import { usuarioSesionSync } from '../sesionSync';

export interface EstadoCalendarioGoogle {
  conectado: boolean;
  correo: string | null;
  ultimaSincronizacion: string | null;
  reconectar: boolean; // el permiso venció (en modo prueba, Google lo vence a los 7 días)
  traerCambios: boolean;
  verOtros: boolean; // dio permiso para leer sus otros calendarios
  calendariosVisibles: { id: string; nombre: string; color: string | null }[];
  ultimosCambios: (CambioTraido & { cuando: string })[];
}

// Un evento de otro calendario de Google, para mostrar en el Calendario de Syntra (no se edita acá).
export interface EventoOtroCalendario {
  id: string; // solo sirve para abrirlo en Google
  titulo: string;
  inicio: string;
  fin: string;
  todoElDia: boolean;
  lugar: string | null;
  calendario: string;
  idCalendario: string;
  color: string | null;
  deGmail: boolean; // lo creó Gmail (vuelos, reservas)
}

const DIAS_CAMBIOS_RECIENTES = 7;
const MAX_CAMBIOS_RECIENTES = 20;

// En Google, un calendario por grupo: así se puede ocultar o compartir cada uno por separado.
const NOMBRES: Record<GrupoCalendario, string> = {
  eventos: 'Syntra · Eventos',
  clases: 'Syntra · Clases',
  sesiones: 'Syntra · Sesiones de estudio',
  material: 'Syntra · Material de estudio',
  metas: 'Syntra · Metas',
};
const ES_DE_SYNTRA = /^Syntra( · .+)?$/;

// Los calendarios de Syntra en Google (también el "Syntra" de antes, si todavía no se pasó).
const idsDeSyntra = (config: ConfigCalendario) =>
  new Set([...Object.values(config.calendarios), config.idCalendario].filter((id): id is string => Boolean(id)));

function usuarioActual(): number {
  const id = usuarioSesionSync();
  if (id == null) throw new Error('No hay una sesión iniciada.');
  return id;
}

// Punto de entrada a la copia de Syntra en Google Calendar (solo de Syntra hacia Google).
// Cada usuario de Syntra conecta su propia cuenta de Google; el permiso se guarda cifrado en esta compu.
export class CalendarioGoogle {
  private readonly oauths = new Map<number, OAuthDrive>();
  private readonly enCurso = new Map<number, Promise<ResultadoSincronizacion | null>>();
  private readonly venceron = new Set<number>();
  private readonly configs: ConfigsCalendario;
  // Enlaces de los eventos de otros calendarios que se mostraron (el renderer solo manda el id).
  private readonly enlaces = new Map<string, string>();

  constructor(
    private readonly items: ItemsParaCalendario,
    private readonly aplicarCambios: AplicarCambiosDeGoogle,
    private readonly carpeta: string,
    private readonly credenciales: CredencialesOAuth,
    private readonly cifrador: Cifrador,
    private readonly abrirNavegador: (url: string) => Promise<void>,
  ) {
    this.configs = new ConfigsCalendario(carpeta);
  }

  private almacen(idUsuario: number) {
    return new AlmacenTokensDrive(path.join(this.carpeta, `calendar-${idUsuario}.bin`), this.cifrador);
  }

  private oauth(idUsuario: number): OAuthDrive {
    let oauth = this.oauths.get(idUsuario);
    if (!oauth) {
      // Con permiso de lectura pide también ver los otros calendarios (al volver a conectar no se pierde).
      const scope = this.configs.leer(idUsuario).permisoLectura ? SCOPE_CALENDAR_LECTURA : SCOPE_CALENDAR;
      oauth = new OAuthDrive(this.credenciales, this.almacen(idUsuario), this.abrirNavegador, fetch, scope);
      this.oauths.set(idUsuario, oauth);
    }
    return oauth;
  }

  private zonaHoraria(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Argentina/Buenos_Aires';
  }

  async estado(): Promise<EstadoCalendarioGoogle> {
    const idUsuario = usuarioActual();
    const config = this.configs.leer(idUsuario);
    return {
      conectado: (await this.oauth(idUsuario).tienePermiso()) && idsDeSyntra(config).size > 0,
      correo: config.correo,
      ultimaSincronizacion: config.ultimaSincronizacion,
      reconectar: this.venceron.has(idUsuario),
      traerCambios: config.traerCambios,
      verOtros: config.permisoLectura,
      calendariosVisibles: config.calendariosVisibles,
      ultimosCambios: config.ultimosCambios,
    };
  }

  // Prende o apaga traer a Syntra lo que se edite en Google.
  async configurar(traerCambios: boolean): Promise<EstadoCalendarioGoogle> {
    const idUsuario = usuarioActual();
    this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), traerCambios });
    return this.estado();
  }

  // Los colores de la paleta de Syntra: los eventos se copian a Google con el color más parecido.
  usarColores(colores: ColoresSyntra): void {
    const idUsuario = usuarioActual();
    const config = this.configs.leer(idUsuario);
    if (JSON.stringify(config.colores) === JSON.stringify(colores)) return;
    this.configs.guardar(idUsuario, { ...config, colores });
    void this.sincronizarEnSegundoPlano(); // así Google cambia de color enseguida
  }

  // Pide a Google permiso para leer los otros calendarios (abre el navegador una vez).
  async permitirLectura(): Promise<EstadoCalendarioGoogle> {
    const idUsuario = usuarioActual();
    const config = this.configs.leer(idUsuario);
    this.configs.guardar(idUsuario, { ...config, permisoLectura: true });
    this.oauths.delete(idUsuario);
    try {
      await this.oauth(idUsuario).conectar();
    } catch (error) {
      this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), permisoLectura: config.permisoLectura });
      this.oauths.delete(idUsuario);
      throw error;
    }
    this.venceron.delete(idUsuario);
    return this.estado();
  }

  // Los otros calendarios de la cuenta (sin los de Syntra), para elegir cuáles ver.
  async listarCalendarios(): Promise<CalendarioDeGoogle[]> {
    const idUsuario = usuarioActual();
    const config = this.configs.leer(idUsuario);
    if (!config.permisoLectura) return [];
    const deSyntra = idsDeSyntra(config);
    const lista = (await this.leerDeGoogle(idUsuario, (cliente) => cliente.listarCalendarios()))
      .filter((c) => !deSyntra.has(c.id) && !ES_DE_SYNTRA.test(c.nombre));
    // Si en Google cambió el nombre o el color de alguno de los elegidos, se actualiza.
    const visibles = lista.filter((c) => config.calendariosVisibles.some((v) => v.id === c.id));
    if (JSON.stringify(visibles) !== JSON.stringify(config.calendariosVisibles)) {
      this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), calendariosVisibles: visibles });
    }
    return lista;
  }

  async elegirCalendarios(ids: string[]): Promise<EstadoCalendarioGoogle> {
    const idUsuario = usuarioActual();
    const elegidos = (await this.listarCalendarios()).filter((c) => ids.includes(c.id));
    this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), calendariosVisibles: elegidos });
    return this.estado();
  }

  // Eventos de los otros calendarios elegidos, para el mes que se está mirando.
  async eventosOtros(desde: Date, hasta: Date): Promise<EventoOtroCalendario[]> {
    const idUsuario = usuarioActual();
    const config = this.configs.leer(idUsuario);
    if (!config.permisoLectura || config.calendariosVisibles.length === 0) return [];
    const resultado: EventoOtroCalendario[] = [];
    await this.leerDeGoogle(idUsuario, async (cliente) => {
      for (const cal of config.calendariosVisibles) {
        for (const e of await cliente.eventosEntre(cal.id, desde, hasta)) {
          const id = crypto.createHash('sha1').update(`${cal.id}|${e.id}`).digest('hex').slice(0, 20);
          if (e.enlace) this.enlaces.set(id, e.enlace);
          resultado.push({
            id, titulo: e.titulo, inicio: e.inicio, fin: e.fin, todoElDia: e.todoElDia, lugar: e.lugar,
            calendario: cal.nombre, idCalendario: cal.id, color: cal.color, deGmail: e.deGmail,
          });
        }
      }
    });
    return resultado;
  }

  // Abre en el navegador un evento de otro calendario (solo los que se mostraron, y solo de Google).
  async abrirEvento(id: string): Promise<void> {
    const enlace = this.enlaces.get(id);
    if (!enlace || !new URL(enlace).hostname.endsWith('google.com')) throw new Error('No se encontró ese evento de Google.');
    const correo = this.configs.leer(usuarioActual()).correo;
    await this.abrirNavegador(conCuenta(enlace, correo));
  }

  // Lee de Google con el permiso de lectura; si Google no lo dio, lo avisa claro.
  private async leerDeGoogle<T>(idUsuario: number, leer: (cliente: ClienteCalendar) => Promise<T>): Promise<T> {
    const oauth = this.oauth(idUsuario);
    try {
      return await leer(new ClienteCalendar(() => oauth.obtenerAccessToken(false)));
    } catch (error) {
      if (error instanceof ErrorSinPermiso) {
        this.venceron.add(idUsuario);
        throw new Error('El permiso de Google venció. Tocá "Conectar" para darlo de nuevo.');
      }
      if (error instanceof ErrorCalendar && error.estado === 403) {
        this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), permisoLectura: false, calendariosVisibles: [] });
        this.oauths.delete(idUsuario);
        throw new Error('Google no dio permiso para leer tus calendarios. Volvé a tocar "Ver otros calendarios" y aceptá el permiso.');
      }
      throw error;
    }
  }

  // Abre Google para dar el permiso, crea los calendarios de Syntra (si no existen) y copia todo.
  async conectar(): Promise<EstadoCalendarioGoogle> {
    if (!this.credenciales.clientId) throw new Error('Falta GOOGLE_CLIENT_ID en el .env.');
    const idUsuario = usuarioActual();
    const oauth = this.oauth(idUsuario);
    await oauth.conectar();
    this.venceron.delete(idUsuario);
    const config = this.configs.leer(idUsuario);
    this.configs.guardar(idUsuario, { ...config, correo: oauth.cuenta() ?? config.correo });
    await this.sincronizarUsuario(idUsuario, true);
    return this.estado();
  }

  // Desde la pantalla ("Sincronizar ahora"). Si el permiso venció, avisa que hay que reconectar.
  async sincronizar(): Promise<EstadoCalendarioGoogle> {
    const idUsuario = usuarioActual();
    await this.sincronizarUsuario(idUsuario, true);
    return this.estado();
  }

  // Cada tanto, en segundo plano: nunca abre el navegador ni muestra errores.
  async sincronizarEnSegundoPlano(): Promise<void> {
    const idUsuario = usuarioSesionSync();
    if (idUsuario == null || !(await this.oauth(idUsuario).tienePermiso())) return;
    await this.sincronizarUsuario(idUsuario, false).catch((error) => console.error('[Calendar] Falló la copia automática:', error));
  }

  private sincronizarUsuario(idUsuario: number, avisarErrores: boolean): Promise<ResultadoSincronizacion | null> {
    // Una sola copia a la vez por usuario.
    const previa = this.enCurso.get(idUsuario);
    if (previa) return previa;
    const tarea = this.copiar(idUsuario, avisarErrores).finally(() => this.enCurso.delete(idUsuario));
    this.enCurso.set(idUsuario, tarea);
    return tarea;
  }

  private async copiar(idUsuario: number, avisarErrores: boolean): Promise<ResultadoSincronizacion | null> {
    const oauth = this.oauth(idUsuario);
    const cliente = new ClienteCalendar(() => oauth.obtenerAccessToken(false));
    try {
      const config = this.configs.leer(idUsuario);
      const zona = this.zonaHoraria();
      const calendarios = { ...config.calendarios };
      // Antes había un solo calendario "Syntra": pasa a ser "Syntra · Eventos" y lo demás se mueve a los otros.
      const anterior = !calendarios.eventos ? config.idCalendario : null;
      if (anterior) calendarios.eventos = anterior;
      const existentes = new Map<GrupoCalendario, EventoExistente[]>();
      for (const grupo of GRUPOS_CALENDARIO) {
        const id = calendarios[grupo];
        // Si el usuario borró un calendario en Google, se vuelve a crear.
        if (id && (await cliente.existeCalendario(id))) {
          if (id === anterior) await cliente.renombrarCalendario(id, NOMBRES[grupo]);
          existentes.set(grupo, await cliente.listarEventos(id));
        } else {
          calendarios[grupo] = await cliente.crearCalendario(NOMBRES[grupo], zona);
          existentes.set(grupo, []);
        }
      }
      // Se guardan enseguida: si algo falla después, no se crean de nuevo.
      this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), calendarios, idCalendario: null });

      // Primero se trae lo que se cambió en Google; lo que no se puede traer se vuelve a subir como está en Syntra.
      const todos = [...existentes.values()].flat();
      const conColores = async () => colorearComoSyntra(await this.items.ejecutar(idUsuario), config.colores);
      let items = await conColores();
      let traidos: CambioTraido[] = [];
      const { cambios, editados } = cambiosEnGoogle(todos, items, zona);
      if (config.traerCambios && cambios.length > 0) {
        traidos = await this.aplicarCambios.ejecutar(idUsuario, cambios);
        if (traidos.length > 0) items = await conColores();
      }
      const pasados = new Set(traidos.map((t) => idGoogle(t.clave)));
      const forzar = new Set([...editados].filter((id) => !pasados.has(id)));

      await this.colorearCalendarios(idUsuario, cliente, calendarios, items);

      const resultado: ResultadoSincronizacion = { creadosOActualizados: 0, borrados: 0, sinCambios: 0, fallidos: 0, traidos: traidos.length };
      for (const grupo of GRUPOS_CALENDARIO) {
        const parcial = await sincronizarCalendario(cliente, calendarios[grupo]!, items.filter((i) => i.grupo === grupo), zona, {
          existentes: existentes.get(grupo),
          forzar,
        });
        resultado.creadosOActualizados += parcial.creadosOActualizados;
        resultado.borrados += parcial.borrados;
        resultado.sinCambios += parcial.sinCambios;
        resultado.fallidos += parcial.fallidos;
      }

      const ahora = new Date();
      const limite = ahora.getTime() - DIAS_CAMBIOS_RECIENTES * 86_400_000;
      const ultimosCambios = [...traidos.map((t) => ({ ...t, cuando: ahora.toISOString() })), ...config.ultimosCambios]
        .filter((c) => new Date(c.cuando).getTime() >= limite)
        .slice(0, MAX_CAMBIOS_RECIENTES);
      this.configs.guardar(idUsuario, {
        ...this.configs.leer(idUsuario),
        correo: oauth.cuenta() ?? config.correo,
        ultimaSincronizacion: ahora.toISOString(),
        ultimosCambios,
      });
      this.venceron.delete(idUsuario);
      return resultado;
    } catch (error) {
      if (error instanceof ErrorSinPermiso) {
        this.venceron.add(idUsuario);
        if (avisarErrores) throw new Error('El permiso de Google venció. Tocá "Conectar" para darlo de nuevo.');
        return null;
      }
      if (avisarErrores) throw error;
      return null;
    }
  }

  // Cada calendario "Syntra · …" con el color que más usan sus eventos (solo si cambió).
  // Sin el permiso nuevo (se conectó antes de este cambio) no se puede: queda como está hasta reconectar.
  private async colorearCalendarios(
    idUsuario: number,
    cliente: ClienteCalendar,
    calendarios: Partial<Record<GrupoCalendario, string>>,
    items: { grupo: GrupoCalendario; color?: string }[],
  ): Promise<void> {
    const deseados = colorDeCadaCalendario(items as never);
    const aplicados = { ...this.configs.leer(idUsuario).coloresCalendarios };
    let cambio = false;
    for (const grupo of GRUPOS_CALENDARIO) {
      const color = deseados[grupo];
      const id = calendarios[grupo];
      if (!color || !id || aplicados[grupo] === color) continue;
      try {
        await cliente.colorearCalendario(id, color);
        aplicados[grupo] = color;
        cambio = true;
      } catch (error) {
        if (error instanceof ErrorCalendar && error.estado === 403) return; // falta el permiso: hay que reconectar
        console.error('[Calendar] No se pudo cambiar el color de un calendario:', error);
      }
    }
    if (cambio) this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), coloresCalendarios: aplicados });
  }

  // Borra los calendarios de Syntra de Google (si se puede) y olvida el permiso de esta compu.
  async desconectar(): Promise<EstadoCalendarioGoogle> {
    const idUsuario = usuarioActual();
    const config = this.configs.leer(idUsuario);
    const oauth = this.oauth(idUsuario);
    if (await oauth.tienePermiso()) {
      const cliente = new ClienteCalendar(() => oauth.obtenerAccessToken(false));
      for (const id of idsDeSyntra(config)) {
        await cliente.borrarCalendario(id).catch((error) => console.error('[Calendar] No se pudo borrar un calendario de Google:', error));
      }
    }
    await this.almacen(idUsuario).borrar();
    this.configs.borrar(idUsuario);
    // Los colores de la paleta se guardan: son de Syntra, no de la conexión.
    if (config.colores) this.configs.guardar(idUsuario, { ...this.configs.leer(idUsuario), colores: config.colores });
    this.oauths.delete(idUsuario);
    this.venceron.delete(idUsuario);
    return this.estado();
  }

  cancelarConexion(): void {
    const idUsuario = usuarioSesionSync();
    if (idUsuario != null) this.oauths.get(idUsuario)?.cancelar();
  }
}
