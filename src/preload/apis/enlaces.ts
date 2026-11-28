import { ipcRenderer } from "electron";

export const enlacesApi = {
  abrirEnlace: (datos: { enlace: 'github-dana' | 'github-alba' | 'github-caro' | 'github-ludmila' }) => ipcRenderer.invoke("enlaces:abrir", datos),
};