import { describe, expect, it } from 'vitest';
import { diferencias, mezclar } from '../../../renderer/src/utils/diferencias';

// Conflictos estilo GitHub: comparar dos versiones línea por línea y elegir qué queda.
describe('diferencias entre dos versiones de un texto', () => {
  const mio = ['Unidad 1', 'Probabilidad clásica', 'Ejercicio 3', 'Fin'].join('\n');
  const suyo = ['Unidad 1', 'Probabilidad condicional', 'Ejercicio 3', 'Ejercicio 4', 'Fin'].join('\n');

  it('separa lo igual de lo que cambió', () => {
    expect(diferencias(mio, suyo)).toEqual([
      { tipo: 'igual', lineas: ['Unidad 1'] },
      { tipo: 'cambio', mias: ['Probabilidad clásica'], suyas: ['Probabilidad condicional'] },
      { tipo: 'igual', lineas: ['Ejercicio 3'] },
      { tipo: 'cambio', mias: [], suyas: ['Ejercicio 4'] },
      { tipo: 'igual', lineas: ['Fin'] },
    ]);
  });

  it('sin elegir nada queda mi versión', () => {
    expect(mezclar(diferencias(mio, suyo), {})).toBe(mio);
  });

  it('eligiendo todo lo de la otra persona queda su versión', () => {
    expect(mezclar(diferencias(mio, suyo), { 1: 'suya', 3: 'suya' })).toBe(suyo);
  });

  it('se puede elegir línea por línea y dejar las dos', () => {
    expect(mezclar(diferencias(mio, suyo), { 1: 'ambas', 3: 'suya' })).toBe(
      ['Unidad 1', 'Probabilidad clásica', 'Probabilidad condicional', 'Ejercicio 3', 'Ejercicio 4', 'Fin'].join('\n'),
    );
  });

  it('dos textos iguales no tienen cambios', () => {
    expect(diferencias(mio, mio)).toEqual([{ tipo: 'igual', lineas: mio.split('\n') }]);
  });
});
