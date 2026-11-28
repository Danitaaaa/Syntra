import { ipcRenderer } from 'electron';

export interface EventoProgresoIA {
  id: string;
  estado: 'en_cola' | 'ejecutando' | 'terminado' | 'cancelado' | 'error';
  hechas?: number;
  total?: number;
}

// Lo que pide el main de un PDF escaneado: las páginas como imágenes (para la IA en línea) o el texto (tesseract).
type PedidoEscaneado = { id: string; nombre: string; datos: Uint8Array; modo: 'imagenes' | 'texto' };

export const iaApi = {
  // Router y cola
  generar: (pedido: {
    idTrabajo: string;
    tarea: 'resumen' | 'cuestionario' | 'mapaMental' | 'flashcards';
    texto: string;
    preferencias?: string;
  }) => ipcRenderer.invoke('ia:generar', pedido),
  cancelar: (idTrabajo: string) => ipcRenderer.invoke('ia:cancelar', idTrabajo),

  /** Devuelve la función para desuscribirse: llamala al desmontar el componente. */
  onProgreso: (cb: (e: EventoProgresoIA) => void) => {
    const h = (_: unknown, e: EventoProgresoIA) => cb(e);
    ipcRenderer.on('ia:progreso', h);
    return () => ipcRenderer.removeListener('ia:progreso', h);
  },

  // PDF escaneados: el main pide leer uno y la pantalla devuelve el texto.
  onLeerEscaneado: (cb: (pedido: PedidoEscaneado) => void) => {
    const h = (_: unknown, pedido: PedidoEscaneado) => cb(pedido);
    ipcRenderer.on('escaneados:leer', h);
    return () => ipcRenderer.removeListener('escaneados:leer', h);
  },
  responderEscaneado: (datos: { id: string; resultado: { texto: string } | { imagenes: string[] } | { error: string } }) =>
    ipcRenderer.invoke('escaneados:respuesta', datos),

  // Claves 
  guardarClave: (proveedor: 'luna' | 'gemini', clave: string) => ipcRenderer.invoke('ia:guardarClave', proveedor, clave),
  tieneClave: (proveedor: 'luna' | 'gemini') => ipcRenderer.invoke('ia:tieneClave', proveedor),
  claveEnmascarada: (proveedor: 'luna' | 'gemini') => ipcRenderer.invoke('ia:claveEnmascarada', proveedor),
  borrarClave: (proveedor: 'luna' | 'gemini') => ipcRenderer.invoke('ia:borrarClave', proveedor),

  
  probarConexion: (proveedor: 'luna' | 'gemini' | 'gemma') => ipcRenderer.invoke('ia:probarConexion', proveedor),
  estadoOllama: () => ipcRenderer.invoke('ia:estadoOllama'),
  iaLocalActiva: () => ipcRenderer.invoke('ia:local'),
  // La IA en línea no pudo y la local está apagada: el main pregunta si se usa esta vez.
  onPreguntarIALocal: (cb: (pedido: { id: string }) => void) => {
    const h = (_: unknown, pedido: { id: string }) => cb(pedido);
    ipcRenderer.on('ia:preguntarLocal', h);
    return () => ipcRenderer.removeListener('ia:preguntarLocal', h);
  },
  responderIALocal: (datos: { id: string; usar: boolean }) => ipcRenderer.invoke('ia:respuestaLocal', datos),
  cambiarIaLocal: (usarLocal: boolean) => ipcRenderer.invoke('ia:local:cambiar', usarLocal),

  // Material con IA: generar desde un archivo de Material → pantalla previa → guardar.
  // Para el progreso y para cancelar se usan onProgreso y cancelar (la cola es una sola).
  generarMaterialIA: (datos: unknown) => ipcRenderer.invoke('materialIA:generar', datos),
  descartarMaterialIA: (datos: unknown) => ipcRenderer.invoke('materialIA:descartar', datos),
  guardarMaterialIA: (datos: unknown) => ipcRenderer.invoke('materialIA:guardar', datos),
  listarMaterialesIA: (datos?: unknown) => ipcRenderer.invoke('materialIA:listar', datos),
  obtenerMaterialIA: (datos: unknown) => ipcRenderer.invoke('materialIA:obtener', datos),
  eliminarMaterialIA: (datos: unknown) => ipcRenderer.invoke('materialIA:eliminar', datos),
  // Cuestionarios: corrige el main (las respuestas correctas llegan recién con el resultado).
  responderCuestionario: (datos: unknown) => ipcRenderer.invoke('materialIA:responderCuestionario', datos),
  listarIntentosCuestionario: (datos: unknown) => ipcRenderer.invoke('materialIA:listarIntentos', datos),
  crearMapaMental: () => ipcRenderer.invoke('materialIA:crearMapaMental'),
  editarMapaMental: (datos: unknown) => ipcRenderer.invoke('materialIA:editarMapaMental', datos),
  // Resúmenes como documento: se editan y se guardan como Word en Material › "Resúmenes".
  generarResumenDocumento: (datos: unknown) => ipcRenderer.invoke('resumenIA:generar', datos),
  guardarResumenDocumento: (datos: unknown) => ipcRenderer.invoke('resumenIA:guardar', datos),

  // Chat con IA: las conversaciones quedan guardadas. Para cortar una respuesta: cancelar(trabajoId).
  enviarMensajeChat: (datos: unknown) => ipcRenderer.invoke('chatIA:enviar', datos),
  adjuntarArchivosChat: (datos: unknown) => ipcRenderer.invoke('chatIA:adjuntarArchivos', datos),
  adjuntarMaterialChat: (datos: unknown) => ipcRenderer.invoke('chatIA:adjuntarMaterial', datos),
  verAgendaChat: (datos: unknown) => ipcRenderer.invoke('chatIA:verAgenda', datos),
  proponerPlanEstudio: (datos: unknown) => ipcRenderer.invoke('chatIA:proponerPlan', datos),
  archivosDeMateriaPlan: (datos: unknown) => ipcRenderer.invoke('chatIA:archivosDeMateria', datos),
  guardarPlanEnHistorial: (datos: unknown) => ipcRenderer.invoke('chatIA:guardarPlan', datos),
  listarConversacionesIA: () => ipcRenderer.invoke('chatIA:listar'),
  obtenerConversacionIA: (datos: unknown) => ipcRenderer.invoke('chatIA:obtener', datos),
  renombrarConversacionIA: (datos: unknown) => ipcRenderer.invoke('chatIA:renombrar', datos),
  eliminarConversacionIA: (datos: unknown) => ipcRenderer.invoke('chatIA:eliminar', datos),
};

export type ApiIA = typeof iaApi;
