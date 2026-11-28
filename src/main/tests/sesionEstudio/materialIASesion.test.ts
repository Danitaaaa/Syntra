import { describe, it, expect, vi } from 'vitest';
import { CrearSesionEstudio } from '../../logicaPersistente/gestionDeSesionEstudio/crearSesionEstudio';
import { ModificarSesionEstudio } from '../../logicaPersistente/gestionDeSesionEstudio/modificarSesionEstudio';
import { crearSesionEstudioSchema, modificarSesionEstudioSchema } from '../../logicaPersistente/gestionDeSesionEstudio/dto';
import { materializarSesionEstudio } from '../../logicaPersistente/gestionDeSesionEstudio/materializador';
import { SELECT_SESION_ESTUDIO } from '../../logicaPersistente/gestionDeSesionEstudio/consultas';

// Lo que se genera con IA desde el plan de estudio (mapas mentales, cuestionarios) queda conectado a la sesión.
describe('Sesiones: material generado con IA', () => {
  const base = { nombre: 'Unidad 2', idMateria: 1, duracion: 60, fechaProgramada: '2026-12-01T18:00:00' };
  const filaSesion = {
    id_sesion_estudio: 3, id_usuario: 7, nombre: 'Unidad 2', duracion: 60, id_materia: 1, materia_nombre: 'Probabilidad',
    metodos_estudio: [], estado: 'sin_empezar', metas: [], id_deck: null,
    materiales_ia: [{ idMaterialIA: 11, tipo: 'mapaMental', titulo: 'Probabilidad' }],
  };

  it('al crear, el material es opcional', () => {
    expect(crearSesionEstudioSchema.parse(base).idsMaterialIA).toEqual([]);
    expect(crearSesionEstudioSchema.parse({ ...base, idsMaterialIA: [11, 12] }).idsMaterialIA).toEqual([11, 12]);
  });

  it('al crear la sesión lo conecta, solo si el material es del mismo usuario y sin repetidos', async () => {
    const ejecutar = vi.fn()
      .mockResolvedValueOnce([{ id_sesion_estudio: 3 }]) // INSERT
      .mockResolvedValueOnce([])                         // id_archivo del documento
      .mockResolvedValueOnce([filaSesion]);              // sesión creada
    const documento = { crear: async () => ({ id: 40 }) };
    const sesion = await new CrearSesionEstudio({ ejecutar } as any, documento as any)
      .ejecutar(7, crearSesionEstudioSchema.parse({ ...base, idsMaterialIA: [11, 11, 12] }));
    const [sql, valores] = ejecutar.mock.calls[0];
    expect(sql).toMatch(/INSERT INTO sesion_estudio_material_ia/);
    expect(sql).toMatch(/mi\.id_usuario = \$1/);
    expect(valores[12]).toEqual([11, 12]);
    expect(sesion.materialesIA).toEqual([{ idMaterialIA: 11, tipo: 'mapaMental', titulo: 'Probabilidad' }]);
  });

  it('la sesión trae su material al abrirla', () => {
    expect(SELECT_SESION_ESTUDIO).toMatch(/AS materiales_ia/);
    expect(materializarSesionEstudio({ ...filaSesion, materiales_ia: undefined }).materialesIA).toEqual([]);
  });

  it('al modificar, cambia el mapa conectado (solo material propio) y no toca nada si no vino', async () => {
    const ejecutar = vi.fn(async (sql: string) => (/RETURNING|SELECT/.test(sql) && !/INSERT INTO sesion_estudio_material_ia/.test(sql) ? [filaSesion] : []));
    const modificar = new ModificarSesionEstudio({ ejecutar } as any);
    await modificar.ejecutar(7, modificarSesionEstudioSchema.parse({ idSesion: 3, idsMaterialIA: [12, 12] }));
    const conMaterial = ejecutar.mock.calls.find(([sql]) => /DELETE FROM sesion_estudio_material_ia/.test(sql));
    expect(conMaterial?.[0]).toMatch(/DELETE FROM sesion_estudio_material_ia/);
    expect(conMaterial?.[0]).toMatch(/mi\.id_usuario = \$3/);
    expect(conMaterial?.[1]).toEqual([3, [12], 7]);

    ejecutar.mockClear();
    await modificar.ejecutar(7, modificarSesionEstudioSchema.parse({ idSesion: 3, nombre: 'Otra' }));
    expect(ejecutar.mock.calls.some(([sql]) => /DELETE FROM sesion_estudio_material_ia/.test(sql))).toBe(false);
  });
});
