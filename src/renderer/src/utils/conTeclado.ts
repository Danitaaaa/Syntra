import type { KeyboardEvent } from 'react';

// Para lo que se toca con el mouse y no es un botón: Enter o Espacio hacen lo mismo que el clic.
export const conTeclado = (accion: () => void) => (e: KeyboardEvent) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  e.stopPropagation();
  accion();
};
