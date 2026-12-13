/** Fecha local (no UTC) en formato YYYY-MM-DD. */
export function fechaLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Fecha del turno vigente: de 00:00 a 05:59 todavía pertenece al turno nocturno de ayer. */
export function fechaTurno(d = new Date()): string {
  return fechaLocal(d.getHours() < 6 ? new Date(d.getTime() - 6 * 3600000) : d);
}

export function horaLocal(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  return fechaLocal(new Date(a, m - 1, d + dias));
}

/** "HH:mm" -> minutos desde medianoche; NaN si el formato es inválido. */
export function aMinutos(hora: string): number {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hora.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

/** Clave para ordenar horas de un turno nocturno: 22:30 va antes que 00:45. */
export function ordenEnTurno(hora: string | undefined): number {
  const m = aMinutos(hora ?? '');
  if (Number.isNaN(m)) return 9999;
  return m < 12 * 60 ? m + 1440 : m;
}

/** Duración en minutos; si fin < inicio se asume cruce de medianoche (turno nocturno). */
export function duracionMin(inicio: string, fin: string): number {
  const a = aMinutos(inicio);
  const b = aMinutos(fin);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return b >= a ? b - a : b + 1440 - a;
}
