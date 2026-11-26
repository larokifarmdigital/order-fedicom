/** Formatos de fecha FEDICOM (sección 3.1): date "dd/MM/yyyy", datetime "dd/MM/yyyy HH:mm:ss". */

const dos = (n: number) => String(n).padStart(2, '0');

export function aFechaFedicom(d: Date): string {
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function aFechaHoraFedicom(d: Date): string {
  return `${aFechaFedicom(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;
}

const RE_FECHA_HORA = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}):(\d{2}))?$/;

/** Convierte "dd/MM/yyyy" o "dd/MM/yyyy HH:mm:ss" a Date. Devuelve null si el formato no es válido. */
export function desdeFechaFedicom(texto: string): Date | null {
  const m = RE_FECHA_HORA.exec(texto);
  if (!m) return null;
  const [, dd, mm, yyyy, hh = '00', mi = '00', ss = '00'] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(mi), Number(ss));
  // Rechaza fechas que JavaScript "corrige" (31/02, mes 13, 25:00…).
  const valida =
    d.getFullYear() === Number(yyyy) &&
    d.getMonth() === Number(mm) - 1 &&
    d.getDate() === Number(dd) &&
    d.getHours() === Number(hh) &&
    d.getMinutes() === Number(mi) &&
    d.getSeconds() === Number(ss);
  return valida ? d : null;
}
