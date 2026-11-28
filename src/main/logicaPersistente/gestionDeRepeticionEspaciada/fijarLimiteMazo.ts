import { Persistencia } from '../../persistencia/persistencia';
import { FijarLimiteMazoDTO } from './dto';

// Hasta cuándo se repasa un mazo (por ejemplo, el día del parcial). Después de esa fecha el mazo queda repasado:
// sus tarjetas no vuelven a aparecer aunque el ciclo (1, 3 o 6 días) diga otra cosa. null: sin límite.
export class FijarLimiteMazo {
    constructor(private readonly persistencia: Persistencia) {}

    async ejecutar(datos: FijarLimiteMazoDTO): Promise<void> {
        const filas = await this.persistencia.ejecutar(
            `UPDATE decks SET repasar_hasta = $3::date WHERE id_deck = $2 AND id_usuario = $1 RETURNING id_deck`,
            [datos.usuarioId, datos.deckId, datos.hasta]
        );
        if (filas.length === 0) throw new Error('El mazo no existe.');
    }
}
