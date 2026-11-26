'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface UsuarioSesion {
  user: string;
  nombre: string;
  codigoCliente: string;
  rol: 'farmacia' | 'admin';
}

interface SesionState {
  token: string | null;
  usuario: UsuarioSesion | null;
  iniciarSesion: (token: string) => void;
  cerrarSesion: () => void;
}

/** Lee los datos del token (la firma la comprueba la API; aquí solo se muestran). */
function leerToken(token: string): UsuarioSesion | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const p = JSON.parse(decodeURIComponent(escape(atob(base64)))) as Record<string, string>;
    return { user: p.sub, nombre: p.nombre, codigoCliente: p.codigoCliente, rol: p.rol as UsuarioSesion['rol'] };
  } catch {
    return null;
  }
}

/** Sesión guardada en el navegador (localStorage) para no tener que entrar cada vez. */
export const useSesionStore = create<SesionState>()(
  persist(
    (set) => ({
      token: null,
      usuario: null,
      iniciarSesion: (token) => set({ token, usuario: leerToken(token) }),
      cerrarSesion: () => set({ token: null, usuario: null }),
    }),
    { name: 'larokifarm-sesion' },
  ),
);
