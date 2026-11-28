import { Persistencia } from '../../persistencia/persistencia';

const MAX_ARCHIVOS = 40;

// Los archivos de las carpetas asociadas a una materia del usuario (y sus subcarpetas), de los que la IA puede leer texto.
// El planificador los propone como material del plan.
export class ArchivosDeMateria {
  constructor(private readonly persistencia: Persistencia) {}

  async ejecutar(idUsuario: number, idMateria: number): Promise<number[]> {
    const filas = await this.persistencia.ejecutar<{ id: number }>(
      `WITH RECURSIVE arbol AS (
         SELECT n.id_nodo FROM nodos n
           JOIN materia m ON m.id_materia = n.id_materia
           JOIN formacion f ON f.id_formacion = m.id_formacion
          WHERE n.id_materia = $2 AND f.id_usuario = $1
         UNION
         SELECT h.id_nodo FROM nodos h JOIN arbol a ON h.id_padre = a.id_nodo
       )
       SELECT ar.id_archivo AS id FROM archivos ar JOIN arbol a ON a.id_nodo = ar.id_padre
        WHERE lower(ar.extension) IN ('pdf', 'docx', 'txt', 'md')
        ORDER BY ar.nombre LIMIT ${MAX_ARCHIVOS}`,
      [idUsuario, idMateria],
    );
    return filas.map((f) => f.id);
  }
}
