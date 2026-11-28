import { ipcMain } from 'electron';
import { RepeticionEspaciada } from '../administracionDePersistencia/repeticionEspaciada';
import {
    registrarRevisionSchema,
    guardarRepeticionMaterialSchema,
    pausarRepasoSchema,
    marcarMaterialRepasadoSchema,
    fijarLimiteMazoSchema,
} from '../logicaPersistente/gestionDeRepeticionEspaciada/dto';

function validarUsuarioId(usuarioId: unknown): asserts usuarioId is number {
    if (typeof usuarioId !== 'number' || !Number.isInteger(usuarioId) || usuarioId <= 0) {
        throw new Error('El identificador de usuario no es válido.');
    }
}

export function registerRepeticionEspaciadaIpc(repeticion: RepeticionEspaciada): void {
    ipcMain.handle('repeticionEspaciada:listarFlashcards', async (_event, usuarioId: unknown) => {
        validarUsuarioId(usuarioId);
        return repeticion.listarFlashcardsPendientes(usuarioId);
    });

    ipcMain.handle('repeticionEspaciada:registrarRevision', async (_event, datos: unknown) =>
        repeticion.registrarRevision(registrarRevisionSchema.parse(datos))
    );

    ipcMain.handle('repeticionEspaciada:listarMaterial', async (_event, usuarioId: unknown) => {
        validarUsuarioId(usuarioId);
        return repeticion.listarMaterial(usuarioId);
    });

    ipcMain.handle('repeticionEspaciada:guardarMaterial', async (_event, datos: unknown) =>
        repeticion.guardarMaterial(guardarRepeticionMaterialSchema.parse(datos))
    );

    // Pausar o volver a repasar un material o un mazo.
    ipcMain.handle('repeticionEspaciada:pausar', async (_event, datos: unknown) =>
        repeticion.pausar(pausarRepasoSchema.parse(datos))
    );

    ipcMain.handle('repeticionEspaciada:materialRepasado', async (_event, datos: unknown) =>
        repeticion.marcarMaterialRepasado(marcarMaterialRepasadoSchema.parse(datos))
    );

    ipcMain.handle('repeticionEspaciada:limiteMazo', async (_event, datos: unknown) =>
        repeticion.fijarLimiteMazo(fijarLimiteMazoSchema.parse(datos))
    );

    ipcMain.handle('repeticionEspaciada:listarMazos', async (_event, usuarioId: unknown) => {
        validarUsuarioId(usuarioId);
        return repeticion.listarMazos(usuarioId);
    });
}
