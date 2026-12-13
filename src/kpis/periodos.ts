// Periodo exacto de la terminal de KPIs: semana ISO, mes, trimestre, año o corte, con su etiqueta en español
// de Ecuador, navegación al anterior/siguiente con datos y lectura/escritura en la URL.
import { sumarDias } from '../utils/fechas';

export type TipoPeriodo = 'semana' | 'mes' | 'trimestre' | 'anio' | 'corte';

export const TIPOS: { id: TipoPeriodo; etiqueta: string }[] = [
  { id: 'semana', etiqueta: 'Semana' },
  { id: 'mes', etiqueta: 'Mes' },
  { id: 'trimestre', etiqueta: 'Trimestre' },
  { id: 'anio', etiqueta: 'Año' },
  { id: 'corte', etiqueta: 'Corte' },
];

/** Periodo elegido. `valor`: 2026-W44 · 2026-10 · 2026-Q4 · 2026 · (corte) desde_hasta. */
export interface Seleccion { tipo: TipoPeriodo; valor: string; desde: string; hasta: string }

export interface Corte { desde: string; hasta: string; nombre: string; detalle: string; conDatos: boolean; soloAvisosConHora: boolean }

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const p2 = (n: number) => String(n).padStart(2, '0');
const f = (a: number, m: number, d: number) => `${a}-${p2(m)}-${p2(d)}`;
const partes = (x: string) => x.split('-').map(Number) as [number, number, number];

/** «13-oct» */
export const fechaCorta = (x: string) => { const [, m, d] = partes(x); return `${p2(d)}-${MESES_CORTOS[m - 1]}`; };
/** «26 oct 2026» o «26 oct» */
const diaMes = (x: string, conAnio = false) => { const [a, m, d] = partes(x); return `${d} ${MESES_CORTOS[m - 1]}${conAnio ? ` ${a}` : ''}`; };
/** «26 oct – 1 nov 2026» (repite el año solo si cambia). */
export const tramo = (desde: string, hasta: string) =>
  `${diaMes(desde, desde.slice(0, 4) !== hasta.slice(0, 4))} – ${diaMes(hasta, true)}`;

// --- Semana ISO (lunes a domingo) ---
export function semanaIso(x: string): { anio: number; semana: number } {
  const [a, m, d] = partes(x);
  const t = new Date(Date.UTC(a, m - 1, d));
  const dia = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dia + 3); // jueves de esa semana
  const anio = t.getUTCFullYear();
  const primerJueves = new Date(Date.UTC(anio, 0, 4));
  const semana = 1 + Math.round(((t.getTime() - primerJueves.getTime()) / 86400000 - 3 + ((primerJueves.getUTCDay() + 6) % 7)) / 7);
  return { anio, semana };
}
export function lunesDe(x: string): string {
  const [a, m, d] = partes(x);
  const dia = (new Date(a, m - 1, d).getDay() + 6) % 7;
  return sumarDias(x, -dia);
}
function lunesSemanaIso(anio: number, semana: number): string {
  const cuatroEnero = f(anio, 1, 4);
  return sumarDias(lunesDe(cuatroEnero), (semana - 1) * 7);
}

/** Periodo que contiene la fecha `x`. */
export function periodoDe(tipo: Exclude<TipoPeriodo, 'corte'>, x: string): Seleccion {
  const [a, m] = partes(x);
  if (tipo === 'semana') {
    const { anio, semana } = semanaIso(x);
    const desde = lunesSemanaIso(anio, semana);
    return { tipo, valor: `${anio}-W${p2(semana)}`, desde, hasta: sumarDias(desde, 6) };
  }
  if (tipo === 'mes') return { tipo, valor: `${a}-${p2(m)}`, desde: f(a, m, 1), hasta: f(a, m, new Date(a, m, 0).getDate()) };
  if (tipo === 'trimestre') {
    const q = Math.floor((m - 1) / 3) + 1;
    return { tipo, valor: `${a}-Q${q}`, desde: f(a, q * 3 - 2, 1), hasta: f(a, q * 3, new Date(a, q * 3, 0).getDate()) };
  }
  return { tipo, valor: String(a), desde: f(a, 1, 1), hasta: f(a, 12, 31) };
}

export const corteSel = (desde: string, hasta: string): Seleccion => ({ tipo: 'corte', valor: `${desde}_${hasta}`, desde, hasta });

/** Lee un valor guardado (URL) y lo convierte en periodo; null si no es válido. */
export function desdeValor(tipo: TipoPeriodo, valor: string | null, desde?: string | null, hasta?: string | null): Seleccion | null {
  const fecha = /^\d{4}-\d{2}-\d{2}$/;
  if (tipo === 'corte') return desde && hasta && fecha.test(desde) && fecha.test(hasta) && desde <= hasta ? corteSel(desde, hasta) : null;
  if (!valor) return null;
  let m: RegExpMatchArray | null;
  if (tipo === 'semana' && (m = valor.match(/^(\d{4})-W(\d{1,2})$/))) return periodoDe('semana', sumarDias(lunesSemanaIso(+m[1], +m[2]), 3));
  if (tipo === 'mes' && (m = valor.match(/^(\d{4})-(\d{2})$/)) && +m[2] >= 1 && +m[2] <= 12) return periodoDe('mes', `${m[1]}-${m[2]}-01`);
  if (tipo === 'trimestre' && (m = valor.match(/^(\d{4})-Q([1-4])$/))) return periodoDe('trimestre', f(+m[1], +m[2] * 3 - 2, 1));
  if (tipo === 'anio' && (m = valor.match(/^(\d{4})$/))) return periodoDe('anio', `${m[1]}-01-01`);
  return null;
}

/** Etiqueta visible: «Semana 44 · 26 oct – 1 nov 2026», «Octubre 2026», «T4 2026 · oct – dic», «2026», «Corte 7 oct – 3 nov 2026». */
export function etiqueta(s: Seleccion, hoy: string): string {
  const [a, m] = partes(s.desde);
  let t: string;
  if (s.tipo === 'semana') t = `Semana ${+s.valor.split('-W')[1]} · ${tramo(s.desde, s.hasta)}`;
  else if (s.tipo === 'mes') t = `${mayus(MESES[m - 1])} ${a}`;
  else if (s.tipo === 'trimestre') t = `T${s.valor.slice(-1)} ${a} · ${MESES_CORTOS[m - 1]} – ${MESES_CORTOS[m + 1]}`;
  else if (s.tipo === 'anio') t = String(a);
  else t = `Corte ${tramo(s.desde, s.hasta)}`;
  return s.desde <= hoy && s.hasta > hoy ? `${t} (en curso)` : t;
}

/** Versión para el subtítulo: «Semana 44 (26 oct – 1 nov 2026)». */
export function etiquetaLarga(s: Seleccion, hoy: string): string {
  if (s.tipo === 'semana') return `Semana ${+s.valor.split('-W')[1]} (${tramo(s.desde, s.hasta)})${s.hasta > hoy && s.desde <= hoy ? ' (en curso)' : ''}`;
  return etiqueta(s, hoy);
}

/** ¿Hay alguna fecha con datos dentro de [desde, hasta]? `fechas` está ordenado. */
export function tieneDatos(fechas: string[], desde: string, hasta: string): boolean {
  let lo = 0; let hi = fechas.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (fechas[mid] < desde) lo = mid + 1; else hi = mid; }
  return lo < fechas.length && fechas[lo] <= hasta;
}

/** Periodo más reciente con datos de ese tipo (o el que contiene hoy si no hay datos). */
export function masReciente(tipo: Exclude<TipoPeriodo, 'corte'>, fechas: string[], hoy: string): Seleccion {
  return periodoDe(tipo, fechas.length ? fechas[fechas.length - 1] : hoy);
}

/** Periodo anterior (−1) o siguiente (+1) del mismo tipo que tenga datos; null si no hay. */
export function vecino(s: Seleccion, dir: -1 | 1, fechas: string[], cortes: Corte[]): Seleccion | null {
  if (s.tipo === 'corte') {
    const lista = cortes.filter((c) => c.conDatos).sort((a, b) => a.desde.localeCompare(b.desde));
    const i = lista.findIndex((c) => c.desde === s.desde && c.hasta === s.hasta);
    const sig = i < 0
      ? (dir < 0 ? [...lista].reverse().find((c) => c.hasta < s.desde) : lista.find((c) => c.desde > s.hasta))
      : lista[i + dir];
    return sig ? corteSel(sig.desde, sig.hasta) : null;
  }
  const x = dir < 0 ? [...fechas].reverse().find((d) => d < s.desde) : fechas.find((d) => d > s.hasta);
  return x ? periodoDe(s.tipo, x) : null;
}

// --- URL: ?periodo=semana&valor=2026-W44 · ?periodo=corte&desde=2026-10-07&hasta=2026-11-03 ---
export function leerUrl(): Seleccion | null {
  try {
    const q = new URLSearchParams(window.location.search);
    const tipo = q.get('periodo') as TipoPeriodo | null;
    if (!tipo || !TIPOS.some((t) => t.id === tipo)) return null;
    return desdeValor(tipo, q.get('valor'), q.get('desde'), q.get('hasta'));
  } catch { return null; }
}

export function escribirUrl(s: Seleccion) {
  try {
    const url = new URL(window.location.href);
    ['periodo', 'valor', 'desde', 'hasta'].forEach((k) => url.searchParams.delete(k));
    url.searchParams.set('periodo', s.tipo);
    if (s.tipo === 'corte') { url.searchParams.set('desde', s.desde); url.searchParams.set('hasta', s.hasta); }
    else url.searchParams.set('valor', s.valor);
    window.history.replaceState(window.history.state, '', url);
  } catch { /* sin URL (pruebas): solo en memoria */ }
}
