import { Persistencia } from '../../persistencia/persistencia';
import { PausarRepasoDTO } from './dto';

// Pausar el repaso de un material o dar un mazo por repasado (ya se aprobó), o volver a repasarlo
// (un recuperatorio): al volver, el próximo repaso es el día elegido, o hoy, y el mazo puede tener nueva fecha límite.
export class PausarRepaso {
    constructor(private readonly persistencia: Persistencia) {}

    async ejecutar(datos: PausarRepasoDTO): Promise<void> {
        const desde = datos.proximaRevision ?? null;
        if (datos.tipo === 'material') {
            const filas = await this.persistencia.ejecutar(
                `UPDATE repeticiones_material
                    SET pausada = $3,
                        proxima_revision = CASE WHEN $3 THEN proxima_revision ELSE COALESCE($4::date, CURRENT_DATE) END
                  WHERE id_usuario = $1 AND id_nodo = $2
                  RETURNING id_nodo`,
                [datos.usuarioId, datos.id, datos.pausado, desde]
            );
            if (filas.length === 0) throw new Error('Ese material no tiene repasos habilitados.');
            return;
        }

        const mazos = await this.persistencia.ejecutar(
            // Al volver a repasar se pone la nueva fecha límite (o ninguna).
            `UPDATE decks SET repaso_pausado = $3, repasar_hasta = CASE WHEN $3 THEN repasar_hasta ELSE $4::date END
              WHERE id_deck = $2 AND id_usuario = $1 RETURNING id_deck`,
            [datos.usuarioId, datos.id, datos.pausado, datos.hasta ?? null]
        );
        if (mazos.length === 0) throw new Error('El mazo no existe.');
        // Al volver a repasar, todas las tarjetas tocan desde el día elegido.
        if (!datos.pausado) {
            await this.persistencia.ejecutar(
                `UPDATE flashcards SET proxima_revision = COALESCE($2::date, CURRENT_DATE) WHERE id_deck = $1`,
                [datos.id, desde]
            );
        }
    }
}
