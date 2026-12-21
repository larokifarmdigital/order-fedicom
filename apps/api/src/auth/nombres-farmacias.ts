import type { UsuariosRepository } from './usuarios.repository.js';

/**
 * Nombre de cada farmacia por su código de cliente (sale de usuarios.json).
 * Se usa en los historiales del admin para saber de qué farmacia es cada pedido o devolución.
 * Si no se pueden leer los usuarios, devuelve un mapa vacío (se mostrará el código).
 */
export async function nombresDeFarmacias(usuarios?: UsuariosRepository): Promise<Map<string, string>> {
  const lista = (await usuarios?.listar().catch(() => [])) ?? [];
  return new Map(lista.filter((u) => u.rol === 'farmacia').map((u) => [u.codigoCliente, u.nombre]));
}
