/**
 * Cola simple: ejecuta las tareas de una en una.
 * Se usa para procesar los pedidos en orden y que dos farmacias no se lleven la misma última unidad.
 * (Válido porque la API corre en un solo proceso Node.)
 */
export class Mutex {
  private cola: Promise<unknown> = Promise.resolve();

  ejecutar<T>(tarea: () => Promise<T>): Promise<T> {
    const resultado = this.cola.then(tarea, tarea);
    this.cola = resultado.catch(() => undefined);
    return resultado;
  }
}
