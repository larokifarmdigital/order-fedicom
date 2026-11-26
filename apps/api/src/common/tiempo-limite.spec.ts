import { describe, expect, it } from 'vitest';
import { conTiempoLimite, TiempoAgotadoError } from './tiempo-limite.js';

describe('conTiempoLimite', () => {
  it('devuelve el resultado si llega a tiempo', async () => {
    expect(await conTiempoLimite(Promise.resolve(7), 100, 'prueba')).toBe(7);
  });

  it('lanza TiempoAgotadoError si la operación se cuelga', async () => {
    const colgada = new Promise<never>(() => undefined);
    await expect(conTiempoLimite(colgada, 20, 'prueba')).rejects.toBeInstanceOf(TiempoAgotadoError);
  });

  it('propaga el error original si falla antes del límite', async () => {
    await expect(conTiempoLimite(Promise.reject(new Error('EACCES')), 100, 'prueba')).rejects.toThrow('EACCES');
  });
});
