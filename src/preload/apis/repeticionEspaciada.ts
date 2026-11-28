import { ipcRenderer } from 'electron';

export const repeticionEspaciadaApi = {
  listarFlashcardsPendientes: (usuarioId: number) =>
    ipcRenderer.invoke('repeticionEspaciada:listarFlashcards', usuarioId),
  registrarRevision: (datos: unknown) =>
    ipcRenderer.invoke('repeticionEspaciada:registrarRevision', datos),
  listarRepeticionesMaterial: (usuarioId: number) =>
    ipcRenderer.invoke('repeticionEspaciada:listarMaterial', usuarioId),
  guardarRepeticionMaterial: (datos: unknown) =>
    ipcRenderer.invoke('repeticionEspaciada:guardarMaterial', datos),
  pausarRepaso: (datos: unknown) => ipcRenderer.invoke('repeticionEspaciada:pausar', datos),
  marcarMaterialRepasado: (datos: unknown) => ipcRenderer.invoke('repeticionEspaciada:materialRepasado', datos),
  listarRepasoMazos: (usuarioId: number) => ipcRenderer.invoke('repeticionEspaciada:listarMazos', usuarioId),
  fijarLimiteMazo: (datos: unknown) => ipcRenderer.invoke('repeticionEspaciada:limiteMazo', datos),
};
