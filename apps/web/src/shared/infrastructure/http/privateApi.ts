import axios from 'axios';
import { useSesionStore } from '@/features/auth/store/sesionStore';
import { env } from '@/shared/lib/env';

/**
 * Cliente con autenticación: añade "Authorization: Bearer <token>" (FEDICOM)
 * y cierra la sesión si la API responde 401 (token caducado o inválido).
 */
export const privateApi = axios.create({
  baseURL: env.NEXT_PUBLIC_API_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

privateApi.interceptors.request.use((config) => {
  const token = useSesionStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

privateApi.interceptors.response.use(
  (r) => r,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      useSesionStore.getState().cerrarSesion();
    }
    return Promise.reject(error);
  },
);
