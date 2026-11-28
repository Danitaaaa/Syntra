import { Persistencia } from '../../persistencia/persistencia';
import { GuardarRepeticionMaterialDTO } from './dto';
import { RepeticionMaterial } from './entidades';

// Caso de uso para habilitar o actualizar el repaso de un material.
// El primer repaso es el día elegido (o dentro del intervalo); guardar también lo saca de pausa.
export class GuardarRepeticionMaterial {
    constructor(private readonly persistencia: Persistencia) {}

    async ejecutar(datos: GuardarRepeticionMaterialDTO): Promise<RepeticionMaterial> {
        const filas = await this.persistencia.ejecutar(
            `
            WITH guardada AS (
                INSERT INTO repeticiones_material (id_usuario, id_nodo, intervalo_dias, proxima_revision, pausada)
                VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE + $3::integer), FALSE)
                ON CONFLICT (id_usuario, id_nodo) DO UPDATE SET
                    intervalo_dias = EXCLUDED.intervalo_dias,
                    proxima_revision = EXCLUDED.proxima_revision,
                    pausada = FALSE
                RETURNING id_nodo, intervalo_dias, proxima_revision, pausada
            )
            SELECT g.*, n.nombre FROM guardada g JOIN nodos n ON n.id_nodo = g.id_nodo
            `,
            [datos.usuarioId, datos.nodoId, datos.intervaloDias, datos.proximaRevision ?? null]
        );
        const fila = filas[0];
        return {
            nodoId: fila.id_nodo,
            nombre: fila.nombre,
            intervaloDias: fila.intervalo_dias,
            proximaRevision: fila.proxima_revision,
            pausada: fila.pausada,
        };
    }
}
