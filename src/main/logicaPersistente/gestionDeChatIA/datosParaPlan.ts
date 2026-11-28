import { Persistencia } from '../../persistencia/persistencia';

export interface DatosParaPlan {
  materias: { id: number; nombre: string; estado: string }[];
  metodos: { id: number; nombre: string }[];
}

// Para el planificador: las materias del usuario (sin las aprobadas; primero las que cursa) y los métodos de estudio.
export class ObtenerDatosParaPlan {
  constructor(private readonly persistencia: Persistencia) {}

  async ejecutar(idUsuario: number): Promise<DatosParaPlan> {
    const [materias, metodos] = await Promise.all([
      this.persistencia.ejecutar<{ id: number; nombre: string; estado: string }>(
        `SELECT m.id_materia AS id, m.nombre, m.estado
           FROM materia m JOIN formacion f ON f.id_formacion = m.id_formacion
          WHERE f.id_usuario = $1 AND m.estado <> 'aprobada'
          ORDER BY (m.estado = 'cursando') DESC, m.nombre LIMIT 80`,
        [idUsuario],
      ),
      this.persistencia.ejecutar<{ id: number; nombre: string }>(
        `SELECT id_tipo_metodo_estudio AS id, nombre FROM tipo_metodo_estudio ORDER BY id_tipo_metodo_estudio`,
      ),
    ]);
    return { materias, metodos };
  }
}
