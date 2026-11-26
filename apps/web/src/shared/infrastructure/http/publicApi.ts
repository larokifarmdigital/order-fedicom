import axios from 'axios';
import { env } from '@/shared/lib/env';

/** Cliente para endpoints sin autenticación (login). */
export const publicApi = axios.create({
  baseURL: env.NEXT_PUBLIC_API_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});
