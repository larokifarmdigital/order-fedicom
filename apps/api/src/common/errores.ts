/** Texto de cualquier error (para los logs), sea un Error o lo que se haya lanzado. */
export function mensaje(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
