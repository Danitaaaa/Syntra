import { safeStorage } from 'electron';
import type { Cifrador } from './almacenTokensDrive';

// Hay cifrado de verdad: DPAPI en Windows, el llavero en macOS y Linux. En un Linux sin llavero, Electron
// "cifra" con una clave fija (basic_text), que no protege nada: ahí no se guardan permisos ni claves.
export function hayCifradoSeguro(): boolean {
  if (!safeStorage.isEncryptionAvailable()) return false;
  return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text';
}

// Usa el cifrado del sistema operativo. Lo usan Google Drive, Google Calendar, Spotify y la copia de seguridad.
export const cifradorElectron: Cifrador = {
  disponible: hayCifradoSeguro,
  cifrar: (texto) => safeStorage.encryptString(texto),
  descifrar: (datos) => safeStorage.decryptString(datos),
};
