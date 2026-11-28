import { Persistencia } from '../../persistencia/persistencia';
import { RepasoMazo } from './entidades';
import { MAZO_EN_REPASO } from './consultas';

// Los mazos del usuario con el próximo repaso (la tarjeta que toca primero), la fecha límite y si ya están repasados
// (se marcaron así o pasó la fecha límite).
export class ListarRepasoMazos {
    constructor(private readonly persistencia: Persistencia) {}

    async ejecutar(usuarioId: number): Promise<RepasoMazo[]> {
        const filas = await this.persistencia.ejecutar(
            `SELECT d.id_deck, d.nombre, NOT ${MAZO_EN_REPASO} AS repasado, to_char(d.repasar_hasta, 'YYYY-MM-DD') AS hasta,
                    COUNT(f.id_flashcard)::int AS cantidad, MIN(f.proxima_revision) AS proxima_revision
               FROM decks d LEFT JOIN flashcards f ON f.id_deck = d.id_deck
              WHERE d.id_usuario = $1
              GROUP BY d.id_deck
              ORDER BY 3, MIN(f.proxima_revision) NULLS LAST, d.nombre`,
            [usuarioId]
        );
        return filas.map((fila) => ({
            deckId: fila.id_deck,
            nombre: fila.nombre,
            cantidad: fila.cantidad,
            proximaRevision: fila.proxima_revision,
            pausado: fila.repasado,
            hasta: fila.hasta,
        }));
    }
}
