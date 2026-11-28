import fs from 'node:fs';

// Si se usa la IA local (Ollama + Gemma). En una compu con poca memoria conviene apagarla:
// así Syntra no abre Ollama al iniciar y, sin internet, las funciones de IA no se usan.
export class PreferenciaIALocal {
  constructor(private readonly archivo: string) {}

  activa(): boolean {
    try {
      return JSON.parse(fs.readFileSync(this.archivo, 'utf8')).usarLocal !== false;
    } catch {
      return true; // por defecto, prendida
    }
  }

  cambiar(usarLocal: boolean): void {
    fs.writeFileSync(this.archivo, JSON.stringify({ usarLocal }));
  }
}
