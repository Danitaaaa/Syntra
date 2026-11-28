import { Persistencia } from '../../persistencia/persistencia';
import { MarcarMaterialRepasadoDTO } from './dto';

// "Ya lo repasé": el próximo repaso pasa a dentro del intervalo elegido (1, 3, 7 o 14 días).
export class MarcarMaterialRepasado {
    constructor(private readonly persistencia: Persistencia) {}

    async ejecutar(datos: MarcarMaterialRepasadoDTO): Promise<Date> {
        const filas = await this.persistencia.ejecutar(
            `UPDATE repeticiones_material
                SET proxima_revision = CURRENT_DATE + intervalo_dias
              WHERE id_usuario = $1 AND id_nodo = $2 AND NOT pausada
              RETURNING proxima_revision`,
            [datos.usuarioId, datos.nodoId]
        );
        if (filas.length === 0) throw new Error('Ese material no tiene repasos activos.');
        return filas[0].proxima_revision;
    }
}
