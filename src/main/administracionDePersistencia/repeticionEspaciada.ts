import { RegistrarRevision } from '../logicaPersistente/gestionDeRepeticionEspaciada/registrarRevision';
import { ListarFlashcardsPendientes } from '../logicaPersistente/gestionDeRepeticionEspaciada/listarFlashcardsPendientes';
import { ListarRepeticionesMaterial } from '../logicaPersistente/gestionDeRepeticionEspaciada/listarRepeticionesMaterial';
import { GuardarRepeticionMaterial } from '../logicaPersistente/gestionDeRepeticionEspaciada/guardarRepeticionMaterial';
import { PausarRepaso } from '../logicaPersistente/gestionDeRepeticionEspaciada/pausarRepaso';
import { MarcarMaterialRepasado } from '../logicaPersistente/gestionDeRepeticionEspaciada/marcarMaterialRepasado';
import { ListarRepasoMazos } from '../logicaPersistente/gestionDeRepeticionEspaciada/listarRepasoMazos';
import { FijarLimiteMazo } from '../logicaPersistente/gestionDeRepeticionEspaciada/fijarLimiteMazo';
import {
    GuardarRepeticionMaterialDTO,
    FijarLimiteMazoDTO,
    MarcarMaterialRepasadoDTO,
    PausarRepasoDTO,
    RegistrarRevisionDTO,
} from '../logicaPersistente/gestionDeRepeticionEspaciada/dto';

export class RepeticionEspaciada {
    constructor(
        private readonly listarFlashcardsPendientesCasoUso: ListarFlashcardsPendientes,
        private readonly registrarRevisionCasoUso: RegistrarRevision,
        private readonly listarMaterialCasoUso: ListarRepeticionesMaterial,
        private readonly guardarMaterialCasoUso: GuardarRepeticionMaterial,
        private readonly pausarCasoUso: PausarRepaso,
        private readonly marcarRepasadoCasoUso: MarcarMaterialRepasado,
        private readonly listarMazosCasoUso: ListarRepasoMazos,
        private readonly fijarLimiteCasoUso: FijarLimiteMazo
    ) {}

    async fijarLimiteMazo(datos: FijarLimiteMazoDTO) {
        return this.fijarLimiteCasoUso.ejecutar(datos);
    }

    async listarFlashcardsPendientes(usuarioId: number) {
        return this.listarFlashcardsPendientesCasoUso.ejecutar(usuarioId);
    }

    async registrarRevision(datos: RegistrarRevisionDTO) {
        return this.registrarRevisionCasoUso.ejecutar(datos);
    }

    async listarMaterial(usuarioId: number) {
        return this.listarMaterialCasoUso.ejecutar(usuarioId);
    }

    async guardarMaterial(datos: GuardarRepeticionMaterialDTO) {
        return this.guardarMaterialCasoUso.ejecutar(datos);
    }

    async pausar(datos: PausarRepasoDTO) {
        return this.pausarCasoUso.ejecutar(datos);
    }

    async marcarMaterialRepasado(datos: MarcarMaterialRepasadoDTO) {
        return this.marcarRepasadoCasoUso.ejecutar(datos);
    }

    async listarMazos(usuarioId: number) {
        return this.listarMazosCasoUso.ejecutar(usuarioId);
    }
}
