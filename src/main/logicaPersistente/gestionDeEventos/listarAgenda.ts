import type { ItemsParaCalendario } from '../gestionDeCalendarioGoogle/itemsParaCalendario';
import type { ItemAgenda } from '../gestionDeCalendarioGoogle/entidades';
import type { ListarAgendaDTO } from './dto';

const dos = (n: number) => String(n).padStart(2, '0');
const dia = (f: Date) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;

// Lo que el Calendario de Syntra muestra además de los eventos: sesiones de estudio, repasos de material y metas.
// Las clases se ven en Horarios (a Google sí se copian).
export class ListarAgenda {
  constructor(private readonly items: ItemsParaCalendario) {}

  async ejecutar(datos: ListarAgendaDTO): Promise<ItemAgenda[]> {
    const elementos = await this.items.ejecutar(datos.usuarioId, new Date(), { desde: datos.desde, hasta: datos.hasta });
    const agenda: ItemAgenda[] = [];
    for (const item of elementos) {
      if (item.grupo === 'eventos' || item.grupo === 'clases') continue; // los eventos ya los muestra el calendario
      agenda.push({
        clave: item.clave,
        grupo: item.grupo,
        id: Number(item.clave.slice(2)),
        titulo: item.titulo,
        inicio: item.todoElDia ? dia(item.inicio) : item.inicio.toISOString(),
        fin: item.todoElDia ? dia(item.fin) : item.fin.toISOString(),
        todoElDia: Boolean(item.todoElDia),
      });
    }
    return agenda.sort((a, b) => a.inicio.localeCompare(b.inicio));
  }
}
