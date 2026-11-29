import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs/promises', () => ({ unlink: vi.fn(async () => undefined) }));
import { BDFalsa, crearSyncFalso, type SyncFalso } from './fakes';
import { EliminarProyecto } from '../../logicaPersistente/gestionDeProyectos/eliminarProyecto';
import { PasarPropiedadYSalir } from '../../logicaPersistente/gestionDeProyectos/pasarPropiedad';
import { ResolverProyectoNoDisponible } from '../../logicaPersistente/gestionDeProyectos/proyectoNoDisponible';
import { SincronizarProyecto } from '../../logicaPersistente/gestionDeProyectos/sincronizarProyecto';
import { ErrorSincronizacion } from '../../logicaPersistente/gestionDeProyectos/erroresSincronizacion';
import { CoordinadorSincronizacion } from '../../logicaPersistente/gestionDeProyectos/coordinadorSincronizacion';

const miembro = (mail: string, rol: 'propietario' | 'editor' | 'lector' = 'editor', o: object = {}) =>
    ({ mail, rol, activo: true, pendiente: false, fechaUnion: null, fechaBaja: null, ...o });

let bd: BDFalsa;
let sync: SyncFalso & { proyectoVisible?: ReturnType<typeof vi.fn> };

beforeEach(() => {
    bd = new BDFalsa().publicar(1, 'R1').fijarRol(1, 10, 'propietario').fijarRol(1, 11, 'editor');
    bd.sobre(/SELECT LOWER\(email\) AS email FROM usuarios WHERE id_usuario = \$1/, (v) => [
        { email: Number(v[0]) === 10 ? 'prop@x.com' : 'ana@x.com' },
    ]);
    sync = crearSyncFalso();
    sync.listarMiembrosRemotos.mockResolvedValue([miembro('prop@x.com', 'propietario'), miembro('ana@x.com', 'editor')]);
});

describe('el propietario pasa el proyecto y sale (casos 124, 125)', () => {
    const pasar = (idSolicitante: number, mail: string) =>
        new PasarPropiedadYSalir(bd, sync as any).ejecutar({ idProyecto: 1, idUsuarioSolicitante: idSolicitante, mailNuevoPropietario: mail });

    it('primero nombra al nuevo propietario y después sale', async () => {
        await pasar(10, 'ANA@x.com');
        expect(sync.gestionarMiembroPorMail.mock.calls).toEqual([
            ['R1', 'ana@x.com', 'alta', 'propietario'],
            ['R1', 'prop@x.com', 'baja'],
        ]);
        expect(bd.que(/SET rol = 'propietario'/)[0].valores).toEqual([1, 'ana@x.com']);
        expect(bd.que(/SET rol = 'editor', fecha_baja = NOW\(\)/)[0].valores).toEqual([1, 10]);
    });
    it('con la función del servidor lo hace en un solo paso', async () => {
        const transferir = vi.fn(async () => undefined);
        (sync as any).transferirPropiedad = transferir;
        await pasar(10, 'ana@x.com');
        expect(transferir).toHaveBeenCalledWith('R1', 'ana@x.com');
        expect(sync.gestionarMiembroPorMail).not.toHaveBeenCalled();
        expect(bd.que(/SET rol = 'editor', fecha_baja = NOW\(\)/)).toHaveLength(1);
    });
    it('solo el propietario puede', async () => {
        await expect(pasar(11, 'prop@x.com')).rejects.toThrow('No tenés permisos');
        expect(sync.gestionarMiembroPorMail).not.toHaveBeenCalled();
    });
    it('el nuevo propietario tiene que ser integrante activo', async () => {
        await expect(pasar(10, 'nadie@x.com')).rejects.toThrow('no es integrante activa');
        sync.listarMiembrosRemotos.mockResolvedValue([miembro('ana@x.com', 'editor', { pendiente: true })]);
        await expect(pasar(10, 'ana@x.com')).rejects.toThrow('no es integrante activa');
        expect(sync.gestionarMiembroPorMail).not.toHaveBeenCalled();
    });
});

describe('eliminar un proyecto que ya no está en el servidor', () => {
    const eliminar = () => new EliminarProyecto(bd, sync as any).ejecutar({ idProyecto: 1, idUsuario: 10 });
    beforeEach(() => { bd.sobre(/^SELECT id_nodo_raiz FROM proyectos/, [{ id_nodo_raiz: 77 }]); });

    it('si el servidor dice que no existe, lo borra igual de la compu', async () => {
        sync.enviarCambios.mockRejectedValue(new ErrorSincronizacion('NO_ENCONTRADO', 'no existe'));
        await eliminar();
        expect(bd.que(/^DELETE FROM proyectos/)).toHaveLength(1);
    });
    it('si falla por otra cosa pero el proyecto ya no se ve en el servidor, también', async () => {
        sync.enviarCambios.mockRejectedValue(new Error('SIN_PERMISO'));
        sync.proyectoVisible = vi.fn(async () => false);
        await eliminar();
        expect(bd.que(/^DELETE FROM proyectos/)).toHaveLength(1);
    });
    it('si el proyecto sigue en el servidor, no borra nada', async () => {
        sync.enviarCambios.mockRejectedValue(new Error('sin red'));
        sync.proyectoVisible = vi.fn(async () => true);
        await expect(eliminar()).rejects.toThrow('no se eliminó');
        expect(bd.que(/^DELETE FROM/)).toHaveLength(0);
    });
});

describe('proyecto que desapareció del servidor (casos 121, 122)', () => {
    const resolver = (guardarCopia: boolean) =>
        new ResolverProyectoNoDisponible(bd).ejecutar({ idProyecto: 1, idUsuario: 11, guardarCopia });
    beforeEach(() => {
        bd.sobre(/^SELECT p.id_nodo_raiz, p.nombre FROM proyectos p/, [{ id_nodo_raiz: 77, nombre: 'CdD' }]);
        bd.sobre(/^SELECT id_nodo_raiz FROM proyectos/, [{ id_nodo_raiz: 77 }]);
    });

    it('guardar copia: queda en Proyectos como "(copia)", solo local y sin nada para sincronizar', async () => {
        await resolver(true);
        expect(bd.que(/^DELETE FROM proyectos/)).toHaveLength(0);
        expect(bd.que(/DELETE FROM nodos/)).toHaveLength(0);
        const upd = bd.que(/^UPDATE proyectos SET no_disponible = FALSE, copia_local = TRUE, id_remoto = NULL/)[0];
        expect(upd.valores).toEqual([1, 'CdD (copia)']);
        expect(bd.que(/^UPDATE proyecto_miembros SET rol = 'propietario'/)[0].valores).toEqual([1, 11]);
        expect(bd.que(/^DELETE FROM cola_sincronizacion/)).toHaveLength(1);
    });
    it('una copia local no se sincroniza', async () => {
        bd.publicar(1, null);
        bd.sobre(/^SELECT id_remoto, nombre, version_servidor FROM proyectos/, [{ id_remoto: null, nombre: 'CdD (copia)', version_servidor: 0 }]);
        bd.sobre(/^SELECT copia_local FROM proyectos/, [{ copia_local: true }]);
        const edicion = { aplicarCambioRemoto: vi.fn(), marcarPendiente: vi.fn(), subirPendientes: vi.fn(async () => ({})) };
        const r = await new SincronizarProyecto(bd, sync as any, edicion as any).ejecutar({ idProyecto: 1, idUsuario: 11 });
        expect(r.enviados).toBe(0);
        expect(sync.publicarProyecto).not.toHaveBeenCalled();
    });
    it('no guardar: borra el proyecto con su carpeta y archivos', async () => {
        await resolver(false);
        expect(bd.que(/^DELETE FROM proyectos/)).toHaveLength(1);
        expect(bd.que(/DELETE FROM nodos/)).toHaveLength(1);
        expect(bd.que(/copia_local = TRUE/)).toHaveLength(0);
    });
    it('no toca un proyecto que sigue disponible', async () => {
        bd.sobre(/^SELECT p.id_nodo_raiz, p.nombre FROM proyectos p/, []);
        const b2 = new BDFalsa().sobre(/^SELECT p.id_nodo_raiz/, []);
        await expect(new ResolverProyectoNoDisponible(b2).ejecutar({ idProyecto: 1, idUsuario: 11, guardarCopia: true }))
            .rejects.toThrow('todavía está disponible');
    });

    beforeEach(() => {
        bd.sobre(/^SELECT id_remoto, nombre, version_servidor FROM proyectos/, [{ id_remoto: 'R1', nombre: 'CdD', version_servidor: 0 }]);
    });
    it('la sincronización avisa con PROYECTO_NO_DISPONIBLE cuando el proyecto ya no se ve', async () => {
        sync.recibirCambios.mockRejectedValue(new ErrorSincronizacion('NO_ENCONTRADO', 'no existe'));
        sync.proyectoVisible = vi.fn(async () => false);
        const edicion = { aplicarCambioRemoto: vi.fn(), marcarPendiente: vi.fn(), subirPendientes: vi.fn(async () => ({})) };
        const s = new SincronizarProyecto(bd, sync as any, edicion as any);
        await expect(s.ejecutar({ idProyecto: 1, idUsuario: 11 })).rejects.toMatchObject({ codigo: 'PROYECTO_NO_DISPONIBLE' });
    });
    it('sin conexión no lo da por desaparecido', async () => {
        sync.recibirCambios.mockRejectedValue(new ErrorSincronizacion('SIN_CONEXION', 'sin red'));
        sync.proyectoVisible = vi.fn(async () => false);
        const edicion = { aplicarCambioRemoto: vi.fn(), marcarPendiente: vi.fn(), subirPendientes: vi.fn(async () => ({})) };
        const s = new SincronizarProyecto(bd, sync as any, edicion as any);
        await expect(s.ejecutar({ idProyecto: 1, idUsuario: 11 })).rejects.toMatchObject({ codigo: 'SIN_CONEXION' });
    });
});

describe('el coordinador ante un proyecto que desapareció o un nuevo propietario', () => {
    const armar = (resultado: () => Promise<any>) => {
        const emitidos: any[] = [];
        bd.sobre(/^SELECT nombre FROM proyectos/, [{ nombre: 'CdD' }]);
        const coord = new CoordinadorSincronizacion(bd, sync as any, { ejecutar: vi.fn(resultado) }, (e) => emitidos.push(e));
        return { coord: coord as any, emitidos };
    };

    it('lo marca como no disponible, deja de vigilarlo y avisa', async () => {
        bd.sobre(/^SELECT 1 FROM proyecto_miembros/, [{ '?column?': 1 }]);
        const { coord, emitidos } = armar(async () => { throw new ErrorSincronizacion('PROYECTO_NO_DISPONIBLE', 'x'); });
        await coord.vigilar(1, 'R1');
        await coord.sincronizarUno(1);
        expect(bd.que(/SET no_disponible = TRUE/)[0].valores).toEqual([1]);
        expect(coord.vigilados.has(1)).toBe(false);
        expect(emitidos).toEqual([{ tipo: 'proyecto_no_disponible', idProyecto: 1, nombre: 'CdD' }]);
    });
    it('a quien salió por su cuenta no le pregunta nada', async () => {
        bd.sobre(/^SELECT 1 FROM proyecto_miembros/, []);
        const { coord, emitidos } = armar(async () => { throw new ErrorSincronizacion('PROYECTO_NO_DISPONIBLE', 'x'); });
        await coord.vigilar(1, 'R1');
        await coord.sincronizarUno(1);
        expect(bd.que(/SET no_disponible = TRUE/)).toHaveLength(0);
        expect(emitidos).toEqual([]);
        expect(coord.vigilados.has(1)).toBe(false);
    });
    it('avisa cuando el usuario pasa a ser propietario', async () => {
        const { coord, emitidos } = armar(async () => ({ enviados: 0, recibidos: 1, versionServidor: 1, ediciones: {}, ahoraPropietario: true }));
        await coord.vigilar(1, 'R1');
        await coord.sincronizarUno(1);
        expect(emitidos).toContainEqual({ tipo: 'ahora_propietario', idProyecto: 1, nombre: 'CdD' });
    });
});
