// KPIs administrativos por empresa (CAF, ALSTOM, CFMQ) calculados con los datos cargados en MetroCore,
// más histogramas con media (μ), desviación (σ), meta y límites de control μ ± 6σ.
// Definiciones y metas tomadas de la ficha «KPIs administrativos por empresa» (ver data/kpisReferencia.ts).
import type { Actividad, Informe, Pieza, Prioridad } from '../types/metro';
import { filtrarPeriodo, rangoPeriodo, type Periodo } from './analitica';
import { sumarDias } from './fechas';
import { quitarAcentos } from './mlEngine';

export interface ValorKpi {
  id: string;
  nombre: string;
  valor: number | null; // null = sin datos en el periodo
  unidad: '%' | 'h' | 'avisos';
  meta: number | null; // null = la meta es una tendencia («bajar mes a mes»)
  metaTexto: string;
  sentido: 'mayor' | 'menor'; // mayor = cuanto más alto mejor
  muestra: number; // casos usados
  detalle?: string; // desglose como en la ficha (por prioridad, % y antigüedad…)
  semaforo?: 'verde' | 'amarillo' | 'rojo'; // cuando la meta no se evalúa sobre el valor mostrado (C4)
  /** Solo RAM: los componentes ya calculados, como números (MTBF y MTTR redondeados igual que en el detalle). */
  ram?: { mtbf: number | null; mttr: number | null; avisos: number; fallasAlta: number };
}

export const estadoKpi = (k: ValorKpi): 'verde' | 'amarillo' | 'rojo' | 'gris' => {
  if (k.semaforo) return k.semaforo;
  if (k.valor === null || k.meta === null) return 'gris';
  const ok = k.sentido === 'mayor' ? k.valor >= k.meta : k.valor <= k.meta;
  if (ok) return 'verde';
  const margen = k.sentido === 'mayor' ? k.valor >= k.meta * 0.9 : k.valor <= k.meta * 1.25 + (k.meta === 0 ? 1 : 0);
  return margen ? 'amarillo' : 'rojo';
};

/** Tiempo meta de atención por prioridad (h), igual que la ficha: ALTA 4 h, MEDIA 48 h, BAJA 96 h. */
export const TIEMPO_META_H: Record<Prioridad, number> = { alta: 4, media: 48, baja: 96 };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export interface DatosKpi {
  informes: Informe[];
  actividades: Actividad[];
  piezas: Pieza[];
}

/** Rango explícito (p. ej. el corte de la ficha) en lugar de Semana/Mes/Trimestre/Año. */
export interface RangoKpi {
  desde: string;
  hasta: string;
  /** Solo avisos con hora de aviso (la hoja AVISOS DE FALLA), como la ficha. */
  soloAvisosConHora?: boolean;
}

// ---------------------------------------------------------------------
// Datos reales frente a la semilla de demostración
// ---------------------------------------------------------------------

/** Registros sintéticos de la semilla de demostración (historial, turno de hoy e informes demo). */
export const esRegistroDemo = (id: string) => /^(ACT-HIST-|ACT-HOY-|INF-DEMO-)/.test(id);
/** Hay datos reales cuando se importó el Excel del Metro (registros XLS-…). */
export const hayDatosReales = (actividades: Actividad[]) => actividades.some((a) => a.id_actividad.startsWith('XLS-'));

/**
 * Fecha desde la que se cuentan Semana / Mes / Trimestre / Año. Con datos reales del Metro es el último día
 * con registros (los del Excel terminan antes de hoy); así la semana y el mes muestran datos. Sin datos reales, hoy.
 */
export function fechaReferencia(actividades: Actividad[], informes: Informe[], hoy: string): string {
  if (!hayDatosReales(actividades)) return hoy;
  let ultima = '';
  for (const a of actividades) if (!esRegistroDemo(a.id_actividad)) {
    const f = (a.aviso_en ?? a.fecha).slice(0, 10);
    if (f <= hoy && f > ultima) ultima = f;
  }
  for (const i of informes) if (!esRegistroDemo(i.id_informe) && i.fecha <= hoy && i.fecha > ultima) ultima = i.fecha;
  return ultima || hoy;
}

/**
 * Con datos reales cargados, los indicadores excluyen la semilla de demostración para que coincidan con la
 * ficha; los informes que el equipo registre en la app sí cuentan. Sin datos reales, se usa todo.
 */
export function datosParaIndicadores<T extends { actividades: Actividad[]; informes: Informe[] }>(d: T): T & { excluidos: number } {
  if (!hayDatosReales(d.actividades)) return { ...d, excluidos: 0 };
  const actividades = d.actividades.filter((a) => !esRegistroDemo(a.id_actividad));
  const informes = d.informes.filter((i) => !esRegistroDemo(i.id_informe) && !esRegistroDemo(i.id_actividad));
  return { ...d, actividades, informes, excluidos: d.actividades.length - actividades.length + d.informes.length - informes.length };
}

// ---------------------------------------------------------------------
// Avisos de falla tal como los define la ficha
// ---------------------------------------------------------------------

const HORA = 3600000;
const DIA = 24 * HORA;
const ORDEN_PRIORIDAD: Prioridad[] = ['alta', 'media', 'baja'];
const normTxt = (s: string) => quitarAcentos(String(s)).toLowerCase().replace(/\s+/g, ' ').trim();

/** Aviso de falla normalizado: tiempos en ms; activo = objeto + ubicación (como en la ficha). */
export interface AvisoKpi {
  conHora: boolean; // false = orden del Excel sin hora de aviso (hoja OT)
  prioridad: Prioridad;
  fecha: string; // día del aviso
  aviso: number | null;
  inicio: number | null;
  fin: number | null; // hora de entrega
  cerrado: boolean; // Terminado / Realizado
  activo: string;
  falla: string;
}

function aMs(iso?: string): number | null {
  if (!iso) return null;
  const [f, h = '00:00'] = iso.split('T');
  const [a, m, d] = f.split('-').map(Number);
  const [hh, mm] = h.split(':').map(Number);
  const t = new Date(a, m - 1, d, hh || 0, mm || 0).getTime();
  return Number.isNaN(t) ? null : t;
}

/**
 * Correctivos como avisos de falla. Los importados del Excel traen hora de aviso, inicio y entrega;
 * los registrados en MetroCore usan la hora planificada como aviso y el cierre del informe como entrega.
 */
export function avisosDe(d: DatosKpi): AvisoKpi[] {
  const informePorActividad = new Map(d.informes.map((i) => [i.id_actividad, i]));
  return d.actividades
    .filter((a) => (a.tipo_trabajo ?? 'preventivo') === 'correctivo' && a.estado !== 'cancelada')
    .map((a) => {
      let aviso = aMs(a.aviso_en);
      let inicio = aMs(a.inicio_en);
      let fin = aMs(a.fin_en);
      if (!a.aviso_en && !a.inicio_en) {
        const inf = informePorActividad.get(a.id_actividad);
        aviso = a.hora_inicio_plan ? aMs(`${a.fecha}T${a.hora_inicio_plan}`) : null;
        if (inf) {
          inicio = aMs(`${inf.fecha}T${inf.hora_inicio}`);
          fin = inicio !== null ? inicio + inf.duracion_min * 60000 : null;
          aviso ??= inicio;
        }
      }
      return {
        conHora: Boolean(a.aviso_en) || !a.id_actividad.startsWith('XLS-'),
        prioridad: a.prioridad ?? 'media',
        fecha: (a.aviso_en ?? a.fecha).slice(0, 10),
        aviso, inicio, fin,
        cerrado: a.cerrada_origen ?? a.estado === 'completada',
        activo: `${normTxt(a.nombre_pieza || a.id_pieza)}|${normTxt(a.ubicacion ?? a.zona ?? '')}`,
        falla: normTxt(a.falla ?? a.descripcion),
      };
    });
}

/** Avisos cuyo activo acumula 3 o más avisos dentro de alguna ventana de 30 días que los incluye. */
function recurrentesEnMes(avisos: AvisoKpi[]): AvisoKpi[] {
  const porActivo = new Map<string, number[]>();
  const t = (a: AvisoKpi) => a.aviso ?? aMs(a.fecha)!;
  avisos.forEach((a) => porActivo.set(a.activo, [...(porActivo.get(a.activo) ?? []), t(a)]));
  porActivo.forEach((xs) => xs.sort((a, b) => a - b));
  return avisos.filter((a) => {
    const xs = porActivo.get(a.activo)!;
    if (xs.length < 3) return false;
    const i = xs.indexOf(t(a));
    // Tres avisos consecutivos que incluyen a este y caben en 30 días.
    return [i - 2, i - 1, i].some((k) => k >= 0 && k + 2 < xs.length && xs[k + 2] - xs[k] <= 30 * DIA);
  });
}

/** Tiempos válidos según la ficha: aviso, inicio y fin presentes, en ese orden y con menos de 60 días. */
const tiemposValidos = (a: AvisoKpi): a is AvisoKpi & { aviso: number; inicio: number; fin: number } =>
  a.aviso !== null && a.inicio !== null && a.fin !== null && a.aviso <= a.inicio && a.inicio <= a.fin && a.fin - a.aviso < 60 * DIA;
const horasAtencion = (a: AvisoKpi) => (a.fin! - a.aviso!) / HORA;
const num1 = (n: number) => n.toLocaleString('es-EC', { maximumFractionDigits: 1 });
const ETQ: Record<Prioridad, string> = { alta: 'ALTA', media: 'MEDIA', baja: 'BAJA' };

/**
 * KPIs comunes + Disponibilidad RAM para un conjunto (una empresa o el consolidado),
 * con las mismas definiciones de la ficha «KPIs administrativos por empresa».
 */
export function calcularKpis(d: DatosKpi, periodo: Periodo, hoy: string, rango?: RangoKpi): ValorKpi[] {
  const { desde, hasta } = rango ?? rangoPeriodo(periodo, hoy);
  if (rango && rango.hasta < hoy) hoy = rango.hasta; // el corte de los abiertos es el último día del rango (como la ficha)
  const enRango = <T extends { fecha: string }>(xs: T[]) => xs.filter((x) => x.fecha >= desde && x.fecha <= hasta);
  const inf = rango ? enRango(d.informes) : filtrarPeriodo(d.informes, periodo, hoy);
  const acts = rango ? enRango(d.actividades) : filtrarPeriodo(d.actividades, periodo, hoy);
  const todos = avisosDe(d).filter((a) => !rango?.soloAvisosConHora || a.conHora);
  const avisos = todos.filter((a) => a.fecha >= desde && a.fecha <= hasta);
  const validos = avisos.filter(tiemposValidos);
  const dePrioridad = (p: Prioridad) => validos.filter((a) => a.prioridad === p);

  // Corte: el último registro cargado (como el «al 3 de noviembre» de la ficha), nunca después de hoy.
  const finHoy = aMs(`${sumarDias(hoy, 1)}T00:00`)!;
  const ultimo = Math.max(0, ...todos.flatMap((a) => [a.aviso, a.inicio, a.fin].filter((t): t is number => t !== null)));
  const corte = Math.min(finHoy, ultimo || finHoy);

  // RAM: fallas = avisos ALTA; activos = los que tuvieron al menos una falla ALTA; horas = días con datos del periodo.
  const altas = avisos.filter((a) => a.prioridad === 'alta');
  // Horas del periodo = días de la ventana que tienen datos cargados (ventana ∩ [primer aviso, último aviso]).
  // Con la ficha (7 oct – 3 nov) son 28 días; en una semana, 7 aunque las fallas ALTA caigan en un solo día.
  const fechas = todos.map((a) => a.fecha).sort();
  const desdeDatos = fechas.length && fechas[0] > desde ? fechas[0] : desde;
  const hastaDatos = fechas.length && fechas[fechas.length - 1] < hasta ? fechas[fechas.length - 1] : hasta;
  const diasDatos = avisos.length ? Math.max(1, Math.round((aMs(hastaDatos)! - aMs(desdeDatos)!) / DIA) + 1) : 0;
  const activosAlta = new Set(altas.map((a) => a.activo)).size;
  const horasAlta = dePrioridad('alta').map(horasAtencion);
  const mttr = horasAlta.length ? horasAlta.reduce((s, h) => s + h, 0) / horasAlta.length : null;
  const mtbf = altas.length ? (diasDatos * 24 * activosAlta) / altas.length : null;
  const disponibilidad = !avisos.length ? null : !altas.length ? 100 : mttr !== null && mtbf !== null ? (mtbf / (mtbf + mttr)) * 100 : null;

  // C1: preventivos programados que se completaron (el Excel solo trae correctivos: sale de MetroCore).
  const exigibles = acts.filter((a) => (a.tipo_trabajo ?? 'preventivo') === 'preventivo' && a.estado !== 'cancelada' && a.fecha < hoy);

  // C2 y C3: tiempo de atención = entrega − aviso, por prioridad.
  const aTiempo = validos.filter((a) => horasAtencion(a) <= TIEMPO_META_H[a.prioridad]);
  const prioridades = ORDEN_PRIORIDAD.filter((p) => dePrioridad(p).length);
  const detalleC2 = prioridades.map((p) => {
    const xs = dePrioridad(p);
    return `${ETQ[p]} ${num1(pct(xs.filter((a) => horasAtencion(a) <= TIEMPO_META_H[p]).length, xs.length)!)} %`;
  }).join(' · ');
  const detalleC3 = prioridades.map((p) => `${ETQ[p]} ${num1(r1(mediana(dePrioridad(p).map(horasAtencion)))!)} h`).join(' · ');

  // C4: avisos sin cerrar al corte, su antigüedad mediana y los ALTA con más de 24 h.
  const abiertos = avisos.filter((a) => !a.cerrado && (a.aviso ?? aMs(a.fecha)!) <= corte);
  const edadDias = (a: AvisoKpi) => (corte - (a.aviso ?? aMs(a.fecha)!)) / DIA;
  const altasVencidas = abiertos.filter((a) => a.prioridad === 'alta' && edadDias(a) > 1).length;
  const edadMediana = mediana(abiertos.map(edadDias));

  // C5: fallas cerradas cuya misma falla vuelve en el mismo activo en 7 días o menos.
  const cerradas = avisos.filter((a) => a.cerrado && a.fin !== null);
  const reincidentes = cerradas.filter((a) => todos.some((o) => o !== a && o.activo === a.activo && o.falla === a.falla
    && (o.aviso ?? aMs(o.fecha)!) > a.fin! && (o.aviso ?? aMs(o.fecha)!) <= a.fin! + 7 * DIA));

  // C6: avisos de activos con 3 o más avisos en un mes (cualquier ventana de 30 días, no el mes calendario).
  const recurrentes = recurrentesEnMes(avisos);

  const noConformes = inf.filter((i) => i.tipo_observacion === 'no_conformidad' || (i.checklist ?? []).some((c) => c.resultado === 'nok'));

  return [
    { id: 'RAM', nombre: 'Disponibilidad RAM', valor: r1(disponibilidad), unidad: '%', meta: 99, metaTexto: '≥ 99 %', sentido: 'mayor', muestra: altas.length,
      detalle: mtbf !== null && mttr !== null ? `MTBF ${num1(Math.round(mtbf))} h · MTTR ${num1(r1(mttr)!)} h` : undefined,
      ram: { mtbf: mtbf === null ? null : Math.round(mtbf), mttr: r1(mttr), avisos: avisos.length, fallasAlta: altas.length } },
    { id: 'C1', nombre: 'Cumplimiento del plan preventivo', valor: pct(exigibles.filter((a) => a.estado === 'completada').length, exigibles.length), unidad: '%', meta: 95, metaTexto: '≥ 95 %', sentido: 'mayor', muestra: exigibles.length },
    { id: 'C2', nombre: 'Fallas resueltas a tiempo', valor: pct(aTiempo.length, validos.length), unidad: '%', meta: 90, metaTexto: '≥ 90 % (ALTA 4 h · MEDIA 48 h · BAJA 96 h)', sentido: 'mayor', muestra: validos.length, detalle: detalleC2 || undefined },
    { id: 'C3', nombre: 'Tiempo de atención, mediana', valor: r1(mediana(horasAlta)), unidad: 'h', meta: 4, metaTexto: 'ALTA ≤ 4 h', sentido: 'menor', muestra: horasAlta.length, detalle: detalleC3 || undefined },
    { id: 'C4', nombre: 'Avisos abiertos y su antigüedad', valor: abiertos.length, unidad: 'avisos', meta: 0, metaTexto: '0 ALTA abiertos > 24 h', sentido: 'menor', muestra: avisos.length,
      semaforo: !avisos.length ? undefined : altasVencidas === 0 ? 'verde' : 'rojo',
      detalle: avisos.length ? `${num1(pct(abiertos.length, avisos.length)!)} % · ${edadMediana === null ? 0 : num1(Math.round(edadMediana))} días · ${altasVencidas} ALTA` : undefined },
    { id: 'C5', nombre: 'Reincidencia a 7 días', valor: pct(reincidentes.length, cerradas.length), unidad: '%', meta: 10, metaTexto: '≤ 10 %', sentido: 'menor', muestra: cerradas.length },
    { id: 'C6', nombre: 'Concentración en activos recurrentes', valor: pct(recurrentes.length, avisos.length), unidad: '%', meta: null, metaTexto: 'Bajar mes a mes', sentido: 'menor', muestra: avisos.length },
    { id: 'C8', nombre: 'No conformidades', valor: pct(noConformes.length, inf.length), unidad: '%', meta: 5, metaTexto: '≤ 5 %', sentido: 'menor', muestra: inf.length },
    { id: 'C9', nombre: 'Calidad del registro', valor: pct(validos.length, avisos.length), unidad: '%', meta: 95, metaTexto: '≥ 95 %', sentido: 'mayor', muestra: avisos.length },
  ];
}

// ---------------------------------------------------------------------
// Histograma con límites de control ±6σ
// ---------------------------------------------------------------------

export type MetricaHistograma = 'atencion' | 'riesgo' | 'vida' | 'cumplimiento';

export const METRICAS: { id: MetricaHistograma; nombre: string; unidad: string; meta: number; sentido: 'mayor' | 'menor' }[] = [
  { id: 'atencion', nombre: 'Tiempo de atención de correctivos', unidad: 'h', meta: 4, sentido: 'menor' },
  { id: 'cumplimiento', nombre: 'Cumplimiento del plan por semana', unidad: '%', meta: 95, sentido: 'mayor' },
  { id: 'riesgo', nombre: 'Riesgo operativo por informe', unidad: 'pts', meta: 50, sentido: 'menor' },
  { id: 'vida', nombre: 'Vida útil restante de piezas', unidad: '%', meta: 30, sentido: 'mayor' },
];

/** Observaciones individuales de la métrica (ya filtradas por periodo cuando aplica). */
export function observaciones(m: MetricaHistograma, d: DatosKpi, periodo: Periodo, hoy: string, rango?: RangoKpi): number[] {
  const { desde, hasta } = rango ?? rangoPeriodo(periodo, hoy);
  const inf = d.informes.filter((i) => i.fecha >= desde && i.fecha <= hasta);
  if (m === 'atencion') {
    return avisosDe(d).filter((a) => (!rango?.soloAvisosConHora || a.conHora) && a.fecha >= desde && a.fecha <= hasta && tiemposValidos(a))
      .map((a) => r1(horasAtencion(a))!);
  }
  if (m === 'riesgo') return inf.map((i) => i.riesgo_score);
  if (m === 'vida') return d.piezas.map((p) => p.porcentaje_vida_util);
  // Cumplimiento semanal: completadas ÷ exigibles de cada semana del periodo.
  const tope = hasta < hoy ? sumarDias(hasta, 1) : hoy;
  const valores: number[] = [];
  for (let ini = desde; ini < tope; ini = sumarDias(ini, 7)) {
    const fin = sumarDias(ini, 6);
    const semana = d.actividades.filter((a) => a.fecha >= ini && a.fecha <= fin && a.fecha < tope && a.estado !== 'cancelada');
    if (semana.length) valores.push(Math.round((semana.filter((a) => a.estado === 'completada').length / semana.length) * 100));
  }
  return valores;
}

export interface Estadistica {
  n: number;
  media: number;
  sigma: number;
  lsc: number; // μ + 6σ
  lic: number; // μ − 6σ
  min: number;
  max: number;
}

export function estadistica(xs: number[]): Estadistica | null {
  if (!xs.length) return null;
  const n = xs.length;
  const media = xs.reduce((s, x) => s + x, 0) / n;
  const sigma = n > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - media) ** 2, 0) / (n - 1)) : 0;
  const r = (v: number) => Math.round(v * 100) / 100;
  return { n, media: r(media), sigma: r(sigma), lsc: r(media + 6 * sigma), lic: r(media - 6 * sigma), min: Math.min(...xs), max: Math.max(...xs) };
}

export interface Cubeta { desde: number; hasta: number; centro: number; etiqueta: string; casos: number }

/** Regla de Sturges (5 a 12 cubetas) sobre el rango de los datos. */
export function histograma(xs: number[]): Cubeta[] {
  if (!xs.length) return [];
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  if (min === max) return [{ desde: min, hasta: max, centro: min, etiqueta: String(min), casos: xs.length }];
  const k = Math.min(12, Math.max(5, Math.ceil(Math.log2(xs.length) + 1)));
  const ancho = (max - min) / k;
  const cubetas: Cubeta[] = Array.from({ length: k }, (_, i) => {
    const desde = min + i * ancho;
    const hasta = desde + ancho;
    const f = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
    return { desde, hasta, centro: (desde + hasta) / 2, etiqueta: `${f(desde)}–${f(hasta)}`, casos: 0 };
  });
  xs.forEach((x) => { cubetas[Math.min(k - 1, Math.floor((x - min) / ancho))].casos++; });
  return cubetas;
}
