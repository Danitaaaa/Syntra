import crypto from 'node:crypto';

// Si la IA en línea no puede responder y la IA local está apagada en Ajustes, se le pregunta al usuario
// si la quiere usar esta vez (o ir a Ajustes). Si llegan varios pedidos juntos, se pregunta una sola vez.
const TIEMPO_MAXIMO_MS = 2 * 60_000;

export class PreguntaIALocal {
  private pendiente: { id: string; respuesta: Promise<boolean>; responder: (si: boolean) => void } | null = null;

  constructor(private readonly preguntar: (id: string) => void) {}

  usarEstaVez(): Promise<boolean> {
    if (this.pendiente) return this.pendiente.respuesta;
    const id = crypto.randomUUID();
    let responder!: (si: boolean) => void;
    const respuesta = new Promise<boolean>((resolver) => {
      const tiempo = setTimeout(() => resolver(false), TIEMPO_MAXIMO_MS);
      responder = (si) => {
        clearTimeout(tiempo);
        resolver(si);
      };
    }).finally(() => {
      this.pendiente = null;
    });
    this.pendiente = { id, respuesta, responder };
    try {
      this.preguntar(id);
    } catch {
      responder(false); // sin ventana no se puede preguntar
    }
    return respuesta;
  }

  responder(id: string, usar: boolean): void {
    if (this.pendiente?.id === id) this.pendiente.responder(usar);
  }
}
