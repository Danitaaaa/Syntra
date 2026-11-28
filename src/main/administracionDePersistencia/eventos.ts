import { CrearEvento } from '../logicaPersistente/gestionDeEventos/crearEvento';
import { ListarEventos } from '../logicaPersistente/gestionDeEventos/listarEventos';
import { ModificarEvento } from '../logicaPersistente/gestionDeEventos/modificarEvento';
import { EliminarEvento } from '../logicaPersistente/gestionDeEventos/eliminarEvento';
import { ListarAgenda } from '../logicaPersistente/gestionDeEventos/listarAgenda';
import type { ItemAgenda } from '../logicaPersistente/gestionDeCalendarioGoogle/entidades';
import { Evento } from '../logicaPersistente/gestionDeEventos/entidades';
import {
  CrearEventoDTO,
  ListarEventosDTO,
  ModificarEventoDTO,
  EliminarEventoDTO,
  ListarAgendaDTO,
} from '../logicaPersistente/gestionDeEventos/dto';

export class Eventos {
  constructor(
    private readonly crearEvento: CrearEvento,
    private readonly listarEventos: ListarEventos,
    private readonly modificarEvento: ModificarEvento,
    private readonly eliminarEvento: EliminarEvento,
    private readonly listarAgenda: ListarAgenda
  ) {}

  async listar(datos: ListarEventosDTO): Promise<Evento[]> {
    return this.listarEventos.ejecutar(datos);
  }
  // Clases, sesiones de estudio, repasos de material y metas del mes, para el Calendario.
  async agenda(datos: ListarAgendaDTO): Promise<ItemAgenda[]> {
    return this.listarAgenda.ejecutar(datos);
  }

  async crear(datos: CrearEventoDTO): Promise<Evento> {
    return this.crearEvento.ejecutar(datos);
  }

  async modificar(datos: ModificarEventoDTO): Promise<Evento> {
    return this.modificarEvento.ejecutar(datos);
  }

  async eliminar(datos: EliminarEventoDTO): Promise<void> {
    return this.eliminarEvento.ejecutar(datos);
  }
}
