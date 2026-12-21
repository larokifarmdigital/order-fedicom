import type { KeyboardEvent } from 'react';

/** id del campo de búsqueda: otras pantallas lo enfocan (p. ej. «Hacer otro pedido»). */
export const ID_BUSCADOR = 'buscador-articulos';

/** Lleva el foco al buscador y selecciona lo escrito, listo para teclear la siguiente búsqueda. */
export function enfocarBuscador() {
  const campo = document.getElementById(ID_BUSCADOR);
  if (campo instanceof HTMLInputElement) {
    campo.focus();
    campo.select();
  }
}

/** Enfoca el control (botón «Añadir» o cantidad) de la fila `indice` de la tabla visible. Devuelve si existía. */
export function enfocarFila(indice: number): boolean {
  const celda = document.querySelector(`[data-fila="${indice}"]`);
  // Primero la cantidad (si ya está en el pedido); si no, el botón «Añadir». No los − / + del selector.
  const control = celda?.querySelector<HTMLElement>('input') ?? celda?.querySelector<HTMLElement>('button');
  control?.focus();
  return !!control;
}

/**
 * Flechas ↑ ↓ para recorrer la tabla como en un programa de gestión; Escape vuelve al buscador.
 * (En el campo de cantidad sustituyen al ↑ ↓ del navegador, que sumaba o restaba una unidad.)
 */
export function moverEntreFilas(e: KeyboardEvent<HTMLElement>, indice: number) {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    enfocarFila(indice + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (indice === 0 || !enfocarFila(indice - 1)) enfocarBuscador();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    enfocarBuscador();
  }
}
