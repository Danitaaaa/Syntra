import {
    ListarNoDisponiblesDTOSchema, ListarNoDisponiblesDTO, ResolverNoDisponibleDTOSchema, ResolverNoDisponibleDTO,
} from './dto';
import { IPersistenciaProyectos } from './interfacesSincronizacion';
import { borrarProyectoLocal } from './eliminarProyecto';

export interface ProyectoNoDisponible { idProyecto: number; nombre: string }

// Proyectos compartidos que desaparecieron del servidor (los eliminó el propietario o quitaron al usuario)
// y esperan que el usuario elija guardar una copia o borrarlos.
export class ListarProyectosNoDisponibles {
    constructor(private persistencia: IPersistenciaProyectos) {}

    async ejecutar(entrada: ListarNoDisponiblesDTO): Promise<ProyectoNoDisponible[]> {
        const dto = ListarNoDisponiblesDTOSchema.parse(entrada);
        const filas = await this.persistencia.ejecutar<{ id_proyecto: number; nombre: string }>(
            `SELECT DISTINCT p.id_proyecto, p.nombre FROM proyectos p
             JOIN proyecto_miembros m ON m.id_proyecto = p.id_proyecto
             WHERE p.no_disponible AND m.id_usuario = $1 AND m.fecha_baja IS NULL
             ORDER BY p.id_proyecto`, [dto.idUsuario]);
        return filas.map(f => ({ idProyecto: f.id_proyecto, nombre: f.nombre }));
    }
}

export class ResolverProyectoNoDisponible {
    constructor(private persistencia: IPersistenciaProyectos) {}

    async ejecutar(entrada: ResolverNoDisponibleDTO): Promise<void> {
        const dto = ResolverNoDisponibleDTOSchema.parse(entrada);
        const [p] = await this.persistencia.ejecutar<{ id_nodo_raiz: number; nombre: string }>(
            `SELECT p.id_nodo_raiz, p.nombre FROM proyectos p
             WHERE p.id_proyecto = $1 AND p.no_disponible
               AND EXISTS (SELECT 1 FROM proyecto_miembros m WHERE m.id_proyecto = p.id_proyecto AND m.id_usuario = $2)`,
            [dto.idProyecto, dto.idUsuario]);
        if (!p) throw new Error('El proyecto no existe o todavía está disponible.');

        if (!dto.guardarCopia) {
            await borrarProyectoLocal(this.persistencia, dto.idProyecto);
            return;
        }

        // La copia sigue en Proyectos como "<nombre> (copia)", con todo lo que tenía (archivos, tareas, eventos, metas),
        // pero solo en esta compu: queda sin servidor, el usuario como único propietario y nada pendiente de subir.
        await this.persistencia.transaccion(async tx => {
            await tx.ejecutar(
                `UPDATE proyectos SET no_disponible = FALSE, copia_local = TRUE, id_remoto = NULL, enlace = NULL, nombre = $2
                 WHERE id_proyecto = $1`,
                [dto.idProyecto, `${p.nombre} (copia)`.slice(0, 100)]);
            await tx.ejecutar(
                `UPDATE proyecto_miembros SET fecha_baja = NOW()
                 WHERE id_proyecto = $1 AND id_usuario IS DISTINCT FROM $2 AND fecha_baja IS NULL`,
                [dto.idProyecto, dto.idUsuario]);
            await tx.ejecutar(
                `UPDATE proyecto_miembros SET rol = 'propietario', fecha_baja = NULL
                 WHERE id_proyecto = $1 AND id_usuario = $2`,
                [dto.idProyecto, dto.idUsuario]);
            await tx.ejecutar(`DELETE FROM cola_sincronizacion WHERE id_proyecto = $1`, [dto.idProyecto]);
            await tx.ejecutar(`DELETE FROM estado_entidad_remota WHERE id_proyecto = $1`, [dto.idProyecto]);
            await tx.ejecutar(`DELETE FROM proyecto_invitaciones WHERE id_proyecto = $1`, [dto.idProyecto]);
        });
    }
}
