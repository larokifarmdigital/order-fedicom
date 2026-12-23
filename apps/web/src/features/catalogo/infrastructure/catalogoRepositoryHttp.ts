import { z } from 'zod';
import { privateApi } from '@/shared/infrastructure/http/privateApi';
import { articuloSchema, type Articulo } from '../domain/models/Articulo';

const lista = z.array(articuloSchema);

export async function buscarArticulos(texto: string): Promise<Articulo[]> {
  const { data } = await privateApi.get('/web/catalogo', { params: { q: texto } });
  return lista.parse(data);
}

export async function disponibilidad(codigos: string[]): Promise<Articulo[]> {
  if (!codigos.length) return [];
  const { data } = await privateApi.get('/web/catalogo/stock', { params: { codigos: codigos.join(',') } });
  return lista.parse(data);
}
