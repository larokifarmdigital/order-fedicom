'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { nuevoNumeroOrigen } from '@/features/pedidos/application/construirPedido';

export interface LineaCarrito {
  codigoArticulo: string;
  descripcion: string;
  precio: number;
  cantidad: number;
}

interface CarritoState {
  lineas: LineaCarrito[];
  /** Farmacia dueña del carrito. Si entra otra en el mismo navegador, el carrito se vacía. */
  codigoCliente: string | null;
  /**
   * numeroPedidoOrigen del envío en curso. Se guarda en el navegador para que, si falla la red
   * y la farmacia reenvía (aunque recargue la página), el servidor reconozca el reintento y no duplique el pedido.
   * Cualquier cambio en las líneas lo anula: un carrito distinto es un pedido distinto.
   */
  numeroOrigen: string | null;
  /** numeroOrigen del último pedido enviado con éxito (para mostrar su resultado). */
  enviado: string | null;
  /** Devuelve el numeroOrigen en curso o crea uno nuevo. */
  reservarNumeroOrigen: () => string;
  anadir: (a: { codigoArticulo: string; descripcion: string; precio: number }) => void;
  cambiarCantidad: (codigo: string, cantidad: number) => void;
  quitar: (codigo: string) => void;
  /** Quita varios artículos de una vez (p. ej. los no disponibles). */
  quitarVarios: (codigos: string[]) => void;
  /** Añade varias líneas con su cantidad (p. ej. «Repetir pedido»). Si ya estaban, suma la cantidad. */
  anadirLineas: (lineas: LineaCarrito[]) => void;
  vaciar: () => void;
  /** El pedido con este numeroOrigen se ha enviado: vacía el carrito si no ha cambiado desde entonces. */
  marcarEnviado: (numeroOrigen: string) => void;
  /** Asocia el carrito a la farmacia que ha entrado; si es otra, lo vacía. */
  asignarCliente: (codigoCliente: string) => void;
}

const vacio = { lineas: [], numeroOrigen: null, enviado: null };

/** Carrito guardado en el navegador: no se pierde si se recarga la página o se va la conexión. */
export const useCarritoStore = create<CarritoState>()(
  persist(
    (set, get) => ({
      ...vacio,
      codigoCliente: null,
      reservarNumeroOrigen: () => {
        const actual = get().numeroOrigen;
        if (actual) return actual;
        const nuevo = nuevoNumeroOrigen();
        set({ numeroOrigen: nuevo });
        return nuevo;
      },
      anadir: ({ codigoArticulo, descripcion, precio }) =>
        set((s) => {
          const existe = s.lineas.find((l) => l.codigoArticulo === codigoArticulo);
          const lineas = existe
            ? s.lineas.map((l) => (l === existe ? { ...l, cantidad: l.cantidad + 1 } : l))
            : [...s.lineas, { codigoArticulo, descripcion, precio, cantidad: 1 }];
          return { lineas, numeroOrigen: null, enviado: null };
        }),
      cambiarCantidad: (codigo, cantidad) =>
        set((s) => ({
          lineas: s.lineas.map((l) =>
            l.codigoArticulo === codigo ? { ...l, cantidad: Math.max(1, Math.min(9999, Math.floor(cantidad) || 1)) } : l,
          ),
          numeroOrigen: null,
          enviado: null,
        })),
      quitar: (codigo) =>
        set((s) => ({ lineas: s.lineas.filter((l) => l.codigoArticulo !== codigo), numeroOrigen: null, enviado: null })),
      quitarVarios: (codigos) =>
        set((s) => ({ lineas: s.lineas.filter((l) => !codigos.includes(l.codigoArticulo)), numeroOrigen: null, enviado: null })),
      anadirLineas: (nuevas) =>
        set((s) => {
          const lineas = [...s.lineas];
          for (const n of nuevas) {
            const i = lineas.findIndex((l) => l.codigoArticulo === n.codigoArticulo);
            if (i >= 0) lineas[i] = { ...lineas[i], cantidad: Math.min(9999, lineas[i].cantidad + n.cantidad) };
            else lineas.push({ ...n, cantidad: Math.max(1, Math.min(9999, n.cantidad)) });
          }
          return { lineas, numeroOrigen: null, enviado: null };
        }),
      vaciar: () => set(vacio),
      marcarEnviado: (numeroOrigen) => {
        if (get().numeroOrigen === numeroOrigen) set({ ...vacio, enviado: numeroOrigen });
      },
      asignarCliente: (codigoCliente) => {
        if (get().codigoCliente !== codigoCliente) set({ ...vacio, codigoCliente });
      },
    }),
    { name: 'larokifarm-carrito' },
  ),
);
