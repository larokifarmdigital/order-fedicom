import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { rutasFedicomSinPrefijo } from './rutas-fedicom.middleware.js';

const pasar = (method: string, url: string, headers: Record<string, string> = {}) => {
  const req = { method, url, headers } as unknown as Request;
  rutasFedicomSinPrefijo(req, {} as Response, () => undefined);
  return req.url;
};

describe('rutasFedicomSinPrefijo (Farmatic llama sin /api)', () => {
  it('las llamadas FEDICOM sin /api van a la API', () => {
    expect(pasar('POST', '/authenticate')).toBe('/api/authenticate');
    expect(pasar('POST', '/pedidos')).toBe('/api/pedidos');
    expect(pasar('GET', '/pedidos/LK202612230001', { authorization: 'Bearer x' })).toBe('/api/pedidos/LK202612230001');
    expect(pasar('GET', '/endpoint-fedicom-protocol-versions', { accept: 'application/json' })).toBe('/api/endpoint-fedicom-protocol-versions');
  });

  it('las páginas de la web y lo que ya lleva /api no se tocan', () => {
    expect(pasar('GET', '/pedidos/', { accept: 'text/html,application/xhtml+xml' })).toBe('/pedidos/');
    expect(pasar('GET', '/devoluciones/nueva/', { accept: 'text/html' })).toBe('/devoluciones/nueva/');
    expect(pasar('GET', '/catalogo/')).toBe('/catalogo/');
    expect(pasar('POST', '/api/pedidos')).toBe('/api/pedidos');
    expect(pasar('GET', '/pedidosx')).toBe('/pedidosx');
  });
});
