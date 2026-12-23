import { describe, expect, it } from 'vitest';
import { codigoSage } from './codigos-articulo.js';

const eanEnSage = new Map([['8718117612253', '206487']]);

describe('codigoSage (CN7 / EAN13 de la farmacia → CodigoArticulo de Sage)', () => {
  it('CN6 tal cual y CN7 sin el dígito de control', () => {
    expect(codigoSage('206487', eanEnSage)).toBe('206487');
    expect(codigoSage('1417132', eanEnSage)).toBe('141713');
  });

  it('EAN13: el de Sage; si no lo tiene y es 847000…, el CN de dentro', () => {
    expect(codigoSage('8718117612253', eanEnSage)).toBe('206487');
    expect(codigoSage('8470001501134', eanEnSage)).toBe('150113');
    expect(codigoSage('8400000000001', eanEnSage)).toBe('8400000000001');
  });

  it('otros códigos no se tocan', () => {
    expect(codigoSage('X', eanEnSage)).toBe('X');
  });
});
