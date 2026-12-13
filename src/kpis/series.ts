// Series de los KPIs para la terminal de gráficos, SIN cambiar ninguna fórmula: cada punto es el KPI calculado
// con las mismas funciones de la app (calcularKpis, indiceEficiencia) sobre los registros desde el inicio del
// periodo hasta ese día (acumulado al corte). El último punto es exactamente el valor que muestra la tabla.
import type { Informe } from '../types/metro';
import { avisosDe, calcularKpis, estadoKpi, type DatosKpi, type ValorKpi } from '../utils/kpis';
import { indiceEficiencia } from '../utils/mlEngine';
import { sumarDias } from '../utils/fechas';
import { DEF, KPIS, type CodigoKpi } from './catalogo';

export interface Punto { t: string; v: number }
export type Estado = 'verde' | 'amarillo' | 'rojo' | 'gris';

export interface SerieKpi {
  codigo: CodigoKpi;
  puntos: Punto[];
  /** Valor actual del periodo (el mismo de la tabla de KPIs). */
  actual: number | null;
  estado: Estado;
  /** Solo BC: costo preventivo por mes (barras); `puntos` es el ahorro estimado por mes. */
  costos?: Punto[];
}

export interface DiaAvisos { t: string; avisos: number; altas: number }

export interface ResultadoSeries {
  series: Record<CodigoKpi, SerieKpi>;
  /** Avisos por día del periodo (panel inferior) y si hubo alguna falla ALTA. */
  volumen: DiaAvisos[];
  ficha: { mtbf: number | null; mttr: number | null; avisos: number; fallasAlta: number; costoPreventivo: number; ahorro: number };
}

export interface RangoSerie { desde: string; hasta: string; soloAvisosConHora?: boolean }

/** Días que se descartan al inicio: con pocos registros el acumulado salta mucho (solo en periodos de 3+ semanas). */
export const DIAS_DESCARTE = 6;

const menor = (a: string, b: string) => (a < b ? a : b);
const mayor = (a: string, b: string) => (a > b ? a : b);
function dias(desde: string, hasta: string): string[] {
  const out: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) out.push(d);
  return out;
}
/** Día de la semana con lunes = 0. */
const diaSemana = (f: string) => { const [a, m, d] = f.split('-').map(Number); return (new Date(a, m - 1, d).getDay() + 6) % 7; };
const ultimoDiaMes = (ym: string) => { const [a, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`; };

const estadoDe = (valor: number | null, meta: number | null, sentido: 1 | -1): Estado =>
  estadoKpi({ id: '', nombre: '', valor, unidad: '%', meta, metaTexto: '', sentido: sentido === 1 ? 'mayor' : 'menor', muestra: 0 });

const DIARIOS: CodigoKpi[] = ['RAM', 'MTBF', 'MTTR', 'C2', 'C3', 'C4', 'C5', 'C6', 'C9'];

/** Valor de un KPI diario dentro del resultado de calcularKpis. */
function valorDe(k: ValorKpi[], c: CodigoKpi): number | null {
  if (c === 'MTBF') return k.find((x) => x.id === 'RAM')?.ram?.mtbf ?? null;
  if (c === 'MTTR') return k.find((x) => x.id === 'RAM')?.ram?.mttr ?? null;
  return k.find((x) => x.id === c)?.valor ?? null;
}

const eficiencia = (d: DatosKpi, desde: string, hasta: string, hoy: string) => indiceEficiencia(
  d.actividades.filter((a) => a.fecha >= desde && a.fecha <= hasta),
  d.informes.filter((i) => i.fecha >= desde && i.fecha <= hasta),
  hoy,
).indice;

const esPreventivo = (i: Informe) => i.tipo_trabajo !== 'correctivo';

/**
 * Construye las series de todos los KPIs para un periodo [desde, hasta] y un conjunto de datos (una operadora o todas).
 * `hoy` es la fecha real: nada se calcula después de hoy.
 */
export function construirSeries(d: DatosKpi, r: RangoSerie, hoy: string): ResultadoSeries {
  const { desde, hasta } = r;
  const rango = { desde, hasta, soloAvisosConHora: r.soloAvisosConHora };
  const limite = menor(hasta, hoy);
  // Valores del periodo: exactamente la llamada que usa la tabla de KPIs.
  const final = calcularKpis(d, 'mes', hoy, rango);
  const ram = final.find((k) => k.id === 'RAM')!;

  // --- KPIs diarios (avisos reales) ---
  const avisos = avisosDe(d).filter((a) => (!r.soloAvisosConHora || a.conHora) && a.fecha >= desde && a.fecha <= limite);
  const fechasAviso = avisos.map((a) => a.fecha).sort();
  const diarios: Record<string, Punto[]> = Object.fromEntries(DIARIOS.map((c) => [c, []]));
  if (fechasAviso.length) {
    const primero = mayor(desde, fechasAviso[0]);
    const ultimo = fechasAviso[fechasAviso.length - 1];
    const tramo = dias(primero, ultimo);
    const inicio = tramo.length >= 21 ? DIAS_DESCARTE : 0;
    tramo.slice(inicio).forEach((dia) => {
      const k = dia === ultimo ? final : calcularKpis(d, 'mes', hoy, { ...rango, hasta: dia });
      DIARIOS.forEach((c) => {
        const v = valorDe(k, c);
        if (v !== null) diarios[c].push({ t: dia, v });
      });
    });
  }

  // --- KPIs semanales (historial de la app): cierre de cada semana (domingo) y el último día ---
  const cortesSemana = dias(desde, limite).filter((x, i, xs) => diaSemana(x) === 6 || i === xs.length - 1);
  const semanales: Record<'C1' | 'C8' | 'EF', Punto[]> = { C1: [], C8: [], EF: [] };
  const efFinal = eficiencia(d, desde, hasta, menor(hoy, hasta));
  const hayApp = d.actividades.some((a) => a.fecha >= desde && a.fecha <= limite) || d.informes.some((i) => i.fecha >= desde && i.fecha <= limite);
  if (hayApp) {
    cortesSemana.forEach((dia, i) => {
      const esUltimo = i === cortesSemana.length - 1;
      const k = esUltimo ? final : calcularKpis(d, 'mes', hoy, { ...rango, hasta: dia });
      (['C1', 'C8'] as const).forEach((c) => {
        const v = valorDe(k, c);
        if (v !== null) semanales[c].push({ t: dia, v });
      });
      semanales.EF.push({ t: dia, v: esUltimo ? efFinal : eficiencia(d, desde, dia, dia) });
    });
  }

  // --- Costo preventivo vs ahorro, por mes completo (no se incluye un mes incompleto) ---
  const ahorro: Punto[] = [];
  const costos: Punto[] = [];
  for (let ym = desde.slice(0, 7); `${ym}-01` <= limite; ) {
    const ini = `${ym}-01`;
    const fin = ultimoDiaMes(ym);
    if (ini >= desde && fin <= limite) {
      const del = d.informes.filter((i) => i.fecha >= ini && i.fecha <= fin);
      if (del.length) {
        ahorro.push({ t: ini, v: Math.round(del.reduce((s, i) => s + i.ahorro_estimado, 0)) });
        costos.push({ t: ini, v: Math.round(del.filter(esPreventivo).reduce((s, i) => s + i.costo_mantenimiento, 0)) });
      }
    }
    ym = sumarDias(fin, 1).slice(0, 7);
  }
  const delPeriodo = d.informes.filter((i) => i.fecha >= desde && i.fecha <= limite);
  const costoPreventivo = Math.round(delPeriodo.filter(esPreventivo).reduce((s, i) => s + i.costo_mantenimiento, 0));
  const ahorroTotal = Math.round(delPeriodo.reduce((s, i) => s + i.ahorro_estimado, 0));
  const retorno = costoPreventivo ? Math.round((ahorroTotal / costoPreventivo) * 100) / 100 : null;

  const series = {} as Record<CodigoKpi, SerieKpi>;
  for (const def of KPIS) {
    const c = def.codigo;
    if (c === 'BC') {
      series.BC = { codigo: c, puntos: ahorro, costos, actual: retorno, estado: estadoDe(retorno, 1, 1) };
    } else if (c === 'EF') {
      series.EF = { codigo: c, puntos: semanales.EF, actual: hayApp ? efFinal : null, estado: estadoDe(hayApp ? efFinal : null, DEF.EF.meta, 1) };
    } else {
      const v = valorDe(final, c);
      const base = final.find((k) => k.id === c);
      const puntos = c === 'C1' || c === 'C8' ? semanales[c] : diarios[c];
      // RAM: meta 99 % con alerta ámbar en 98 % (bajo 98 % queda fuera de meta).
      const estado = c === 'RAM' && v !== null ? (v >= 99 ? 'verde' : v >= DEF.RAM.metaAmbar! ? 'amarillo' : 'rojo')
        : base ? estadoKpi(base) : estadoDe(v, DEF[c].meta, DEF[c].sentido);
      series[c] = { codigo: c, puntos, actual: v, estado };
    }
  }

  const volumen: DiaAvisos[] = [];
  const porDia = new Map<string, DiaAvisos>();
  avisos.forEach((a) => {
    const x = porDia.get(a.fecha) ?? { t: a.fecha, avisos: 0, altas: 0 };
    x.avisos += 1;
    if (a.prioridad === 'alta') x.altas += 1;
    porDia.set(a.fecha, x);
  });
  [...porDia.values()].sort((a, b) => a.t.localeCompare(b.t)).forEach((x) => volumen.push(x));

  return {
    series, volumen,
    ficha: { mtbf: ram.ram?.mtbf ?? null, mttr: ram.ram?.mttr ?? null, avisos: ram.ram?.avisos ?? 0, fallasAlta: ram.ram?.fallasAlta ?? 0, costoPreventivo, ahorro: ahorroTotal },
  };
}

/** Fechas con registros (avisos, actividades e informes) hasta hoy: sirven para saber qué periodos tienen datos. */
export function fechasConDatos(d: DatosKpi, hoy: string): string[] {
  const s = new Set<string>();
  avisosDe(d).forEach((a) => a.fecha <= hoy && s.add(a.fecha));
  d.actividades.forEach((a) => a.fecha <= hoy && s.add(a.fecha));
  d.informes.forEach((i) => i.fecha <= hoy && s.add(i.fecha));
  return [...s].sort();
}

// ---------------------------------------------------------------------
// Estadísticos del rango visible (encabezado, resumen y tabla de comparación)
// ---------------------------------------------------------------------

export interface Resumen { primero: Punto; ultimo: Punto; max: Punto; min: Punto; delta: number; deltaPct: number | null }

export function resumir(puntos: Punto[], desde?: string, hasta?: string): Resumen | null {
  const xs = puntos.filter((p) => (!desde || p.t >= desde) && (!hasta || p.t <= hasta));
  if (!xs.length) return null;
  let max = xs[0];
  let min = xs[0];
  xs.forEach((p) => { if (p.v > max.v) max = p; if (p.v < min.v) min = p; });
  const primero = xs[0];
  const ultimo = xs[xs.length - 1];
  const delta = ultimo.v - primero.v;
  return { primero, ultimo, max, min, delta, deltaPct: primero.v ? (delta / Math.abs(primero.v)) * 100 : null };
}

/** Correlación de Pearson sobre los días comunes; null si hay menos de 3 días o una serie es constante. */
export function correlacion(a: Punto[], b: Punto[], desde?: string, hasta?: string): number | null {
  const mb = new Map(b.map((p) => [p.t, p.v]));
  const pares = a.filter((p) => (!desde || p.t >= desde) && (!hasta || p.t <= hasta) && mb.has(p.t)).map((p) => [p.v, mb.get(p.t)!] as const);
  if (pares.length < 3) return null;
  const n = pares.length;
  const mx = pares.reduce((s, [x]) => s + x, 0) / n;
  const my = pares.reduce((s, [, y]) => s + y, 0) / n;
  let sxy = 0; let sxx = 0; let syy = 0;
  pares.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; });
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
