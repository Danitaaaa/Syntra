import { Persistencia } from '../../persistencia/persistencia';

// Cuánto se guarda el historial de repasos de cada flashcard.
export const DIAS_HISTORIAL = 60;

// Proceso automático (CU 38): borra los repasos de flashcards de hace más de 60 días.
// La tarjeta queda igual (su próxima fecha de repaso no cambia); solo se va el historial viejo.
export class EliminarHistorialExpirado {
  constructor(private readonly persistencia: Persistencia) {}

  // Devuelve cuántos repasos se borraron.
  async ejecutar(ahora: Date = new Date()): Promise<number> {
    const borrados = await this.persistencia.ejecutar(
      `DELETE FROM flashcard_revisiones
        WHERE revisado_en < $1::timestamp - make_interval(days => $2::int)
        RETURNING id_revision`,
      [ahora, DIAS_HISTORIAL],
    );
    return borrados.length;
  }
}
