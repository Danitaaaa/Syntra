import { PasarPropiedadDTOSchema, PasarPropiedadDTO } from './dto';
import { IPersistenciaProyectos, ISincronizador } from './interfacesSincronizacion';
import { exigirPermiso } from './permisos';
import { asegurarConexion, buscarMiembroRemoto, idRemotoDe, mailDelMiembro } from './miembrosRemotos';

// El propietario que se va (abandona o no quiere eliminar el proyecto para todos) elige quién queda
// como propietario: se le pasa el rol y después el propietario anterior sale del proyecto.
export class PasarPropiedadYSalir {
    constructor(
        private persistencia: IPersistenciaProyectos,
        private sincronizador: ISincronizador,
        private dejarDeVigilar?: (idProyecto: number) => void | Promise<void>,
    ) {}

    async ejecutar(entrada: PasarPropiedadDTO): Promise<void> {
        const dto = PasarPropiedadDTOSchema.parse(entrada);
        await exigirPermiso(this.persistencia, dto.idProyecto, dto.idUsuarioSolicitante, 'proyecto.eliminar');

        const yo = await mailDelMiembro(this.persistencia, { idUsuarioMiembro: dto.idUsuarioSolicitante });
        const nuevo = dto.mailNuevoPropietario.toLowerCase();
        if (nuevo === yo) throw new Error('Elegí a otro integrante como propietario.');

        const idRemoto = await idRemotoDe(this.persistencia, dto.idProyecto);
        await asegurarConexion(this.sincronizador);
        // Se deja de sincronizar antes de salir: si no, la próxima sincronización lo vería como "no disponible".
        try { await this.dejarDeVigilar?.(dto.idProyecto); }
        catch (e) { console.warn('[proyectos] no se pudo dejar de vigilar el proyecto:', e); }

        const objetivo = await buscarMiembroRemoto(this.sincronizador, idRemoto, nuevo);
        if (!objetivo || !objetivo.activo || objetivo.pendiente) {
            throw new Error('Esa persona no es integrante activa del proyecto: elegí a otra.');
        }

        if (this.sincronizador.transferirPropiedad) {
            // En el servidor es un solo paso: el proyecto nunca queda sin propietario.
            await this.sincronizador.transferirPropiedad(idRemoto, nuevo);
        } else {
            await this.sincronizador.gestionarMiembroPorMail(idRemoto, nuevo, 'alta', 'propietario');
            await this.sincronizador.gestionarMiembroPorMail(idRemoto, yo, 'baja');
        }

        await this.persistencia.transaccion(async tx => {
            await tx.ejecutar(
                `UPDATE proyecto_miembros SET rol = 'propietario'
                 WHERE id_proyecto = $1 AND fecha_baja IS NULL
                   AND (LOWER(mail) = $2 OR id_usuario = (SELECT id_usuario FROM usuarios WHERE LOWER(email) = $2))`,
                [dto.idProyecto, nuevo]);
            await tx.ejecutar(
                `UPDATE proyecto_miembros SET rol = 'editor', fecha_baja = NOW()
                 WHERE id_proyecto = $1 AND id_usuario = $2 AND fecha_baja IS NULL`,
                [dto.idProyecto, dto.idUsuarioSolicitante]);
        });
    }
}
