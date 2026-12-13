// Analítica del Administrativo: filtros temporales (Semana / Mes / Trimestre / Año), serie histórica,
// puntos críticos de toda la red y comparativo preventivo vs. correctivo. Cada número trae su fórmula.
import { ZONAS, type Actividad, type Informe, type Pieza, type Zona } from '../types/metro';
import { sumarDias } from './fechas';
import { PARAMETROS } from './mlEngine';

export type Periodo = 'semana' | 'mes' | 'trimestre' | 'anio';

export const PERIODOS: { id: Periodo; etiqueta: string; dias: number }[] = [
  { id: 'semana', etiqueta: 'Semana', dias: 7 },
  { id: 'mes', etiqueta: 'Mes', dias: 30 },
  { id: 'trimestre', etiqueta: 'Trimestre', dias: 91 },
  { id: 'anio', etiqueta: 'Año', dias: 365 },
];

export function rangoPeriodo(p: Periodo, hoy: string): { desde: string; hasta: string; texto: string } {
  const { dias, etiqueta } = PERIODOS.find((x) => x.id === p)!;
  const desde = sumarDias(hoy, -(dias - 1));
  return { desde, hasta: hoy, texto: `${etiqueta.toLowerCase()} · ${desde} a ${hoy} (${dias} días)` };
}

export function filtrarPeriodo<T extends { fecha: string }>(lista: T[], p: Periodo, hoy: string): T[] {
  const { desde, hasta } = rangoPeriodo(p, hoy);
  return lista.filter((x) => x.fecha >= desde && x.fecha <= hasta);
}

export interface PuntoSerie {
  etiqueta: string;
  intervenciones: number;
  correctivos: number;
  costo: number;
  ahorro: number;
}

/** Semana → por día · Mes y Trimestre → por semana · Año → por mes. */
export function serieHistorica(informes: Informe[], p: Periodo, hoy: string): PuntoSerie[] {
  const { desde } = rangoPeriodo(p, hoy);
  const cubetas: { desde: string; hasta: string; etiqueta: string }[] = [];
  if (p === 'anio') {
    const [a, m] = hoy.split('-').map(Number);
    for (let k = 11; k >= 0; k--) {
      const fecha = new Date(a, m - 1 - k, 1);
      const ini = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-01`;
      const finMes = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0);
      const fin = `${ini.slice(0, 8)}${String(finMes.getDate()).padStart(2, '0')}`;
      cubetas.push({ desde: ini, hasta: fin, etiqueta: fecha.toLocaleString('es-EC', { month: 'short', year: '2-digit' }) });
    }
  } else {
    const paso = p === 'semana' ? 1 : 7;
    for (let ini = desde; ini <= hoy; ini = sumarDias(ini, paso)) {
      const fin = sumarDias(ini, paso - 1) > hoy ? hoy : sumarDias(ini, paso - 1);
      cubetas.push({ desde: ini, hasta: fin, etiqueta: paso === 1 ? ini.slice(5) : `sem ${ini.slice(5)}` });
    }
  }
  return cubetas.map((c) => {
    const dentro = informes.filter((i) => i.fecha >= c.desde && i.fecha <= c.hasta);
    return {
      etiqueta: c.etiqueta,
      intervenciones: dentro.length,
      correctivos: dentro.filter((i) => i.tipo_trabajo === 'correctivo').length,
      costo: Math.round(dentro.reduce((s, i) => s + i.costo_mantenimiento, 0)),
      ahorro: Math.round(dentro.reduce((s, i) => s + i.ahorro_estimado, 0)),
    };
  });
}

// ---------------------------------------------------------------------
// Puntos críticos de toda la red
// ---------------------------------------------------------------------

export interface PuntoCritico {
  clave: string;
  nombre: string;
  tipo: 'estacion' | 'subsistema';
  incidencias: number; // correctivos o hallazgos graves en el periodo
  desgaste: number; // 0-100: promedio de vida útil consumida de sus piezas
  piezasRojas: number;
  riesgo: number; // 0-100: riesgo promedio de sus informes del periodo
  puntaje: number;
  desglose: string;
}

export const FORMULA_PUNTOS =
  'Puntaje = 0,40 · mín(100; 15 · incidencias) + 0,35 · desgaste medio de sus piezas + 0,25 · riesgo medio de sus informes. '
  + 'Incidencia = correctivo o informe con falla, no conformidad o riesgo de seguridad dentro del periodo.';

const esIncidencia = (i: Informe) =>
  i.tipo_trabajo === 'correctivo' || ['falla', 'no_conformidad', 'riesgo_seguridad'].includes(i.tipo_observacion ?? '');

function evaluarGrupo(clave: string, nombre: string, tipo: PuntoCritico['tipo'], piezas: Pieza[], informes: Informe[]): PuntoCritico {
  const incidencias = informes.filter(esIncidencia).length;
  const desgaste = piezas.length ? piezas.reduce((s, p) => s + (100 - p.porcentaje_vida_util), 0) / piezas.length : 0;
  const riesgo = informes.length ? informes.reduce((s, i) => s + i.riesgo_score, 0) / informes.length : 0;
  const parteInc = Math.min(100, 15 * incidencias);
  const puntaje = Math.round(0.4 * parteInc + 0.35 * desgaste + 0.25 * riesgo);
  return {
    clave, nombre, tipo, incidencias, desgaste: Math.round(desgaste), riesgo: Math.round(riesgo),
    piezasRojas: piezas.filter((p) => p.estado_semaforo === 'rojo').length,
    puntaje,
    desglose: `0,40·${Math.round(parteInc)} + 0,35·${Math.round(desgaste)} + 0,25·${Math.round(riesgo)} = ${puntaje}`,
  };
}

/** Ranking de estaciones/zonas y de subsistemas con más incidencias, desgaste o riesgo. */
export function puntosCriticos(piezas: Pieza[], informesPeriodo: Informe[]): { estaciones: PuntoCritico[]; subsistemas: PuntoCritico[] } {
  const zonaDe = (i: Informe) => i.zona ?? piezas.find((p) => p.id_pieza === i.id_pieza)?.zona;
  const sistemaDe = (i: Informe) => i.sistema ?? piezas.find((p) => p.id_pieza === i.id_pieza)?.sistema;

  const zonas = new Set<Zona>([...piezas.flatMap((p) => (p.zona ? [p.zona] : [])), ...informesPeriodo.flatMap((i) => { const z = zonaDe(i); return z ? [z] : []; })]);
  const estaciones = [...zonas].map((z) => evaluarGrupo(z, ZONAS[z], 'estacion',
    piezas.filter((p) => p.zona === z), informesPeriodo.filter((i) => zonaDe(i) === z)));

  const sistemas = new Set<string>([...piezas.map((p) => p.sistema), ...informesPeriodo.flatMap((i) => { const s = sistemaDe(i); return s ? [s] : []; })]);
  const subsistemas = [...sistemas].map((s) => evaluarGrupo(s, s, 'subsistema',
    piezas.filter((p) => p.sistema === s), informesPeriodo.filter((i) => sistemaDe(i) === s)));

  const orden = (a: PuntoCritico, b: PuntoCritico) => b.puntaje - a.puntaje || b.incidencias - a.incidencias;
  return { estaciones: estaciones.sort(orden), subsistemas: subsistemas.sort(orden) };
}

// ---------------------------------------------------------------------
// Preventivo vs. correctivo (ahorro de anticiparse a la falla)
// ---------------------------------------------------------------------

export interface Comparativo {
  preventivos: number;
  correctivos: number;
  costoPreventivoMedio: number;
  costoCorrectivoMedio: number; // intervención correctiva + falla en servicio
  ahorroPorPreventivo: number;
  ahorroTotalEstimado: number;
  formula: string;
}

export function comparativoPreventivoCorrectivo(informes: Informe[]): Comparativo {
  const prev = informes.filter((i) => i.tipo_trabajo !== 'correctivo');
  const corr = informes.filter((i) => i.tipo_trabajo === 'correctivo');
  const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);
  const fallaMedia = media(corr.map((i) => PARAMETROS.costoFallaEnServicio[i.operadora] ?? PARAMETROS.porDefecto.costoFallaEnServicio));
  const costoPrev = media(prev.map((i) => i.costo_mantenimiento));
  const costoCorr = media(corr.map((i) => i.costo_mantenimiento)) + fallaMedia;
  const ahorroUnit = Math.max(0, costoCorr - costoPrev);
  return {
    preventivos: prev.length,
    correctivos: corr.length,
    costoPreventivoMedio: Math.round(costoPrev),
    costoCorrectivoMedio: Math.round(costoCorr),
    ahorroPorPreventivo: Math.round(ahorroUnit),
    ahorroTotalEstimado: Math.round(prev.reduce((s, i) => s + i.ahorro_estimado, 0)),
    formula: `Ahorro por preventivo = (costo correctivo medio ${Math.round(costoCorr)} USD, incluye falla en servicio) − `
      + `(costo preventivo medio ${Math.round(costoPrev)} USD) = ${Math.round(ahorroUnit)} USD`,
  };
}

/** Desglose del cumplimiento con el texto que pide el mentor: "9 completadas ÷ 12 exigibles = 75 %". */
export function desgloseCumplimiento(actividades: Actividad[], hoy: string) {
  const exigibles = actividades.filter((a) => a.estado !== 'cancelada' && a.fecha <= hoy);
  const completadas = exigibles.filter((a) => a.estado === 'completada').length;
  const pct = exigibles.length ? Math.round((completadas / exigibles.length) * 100) : 0;
  return {
    completadas, exigibles: exigibles.length, porcentaje: pct,
    texto: `${completadas} actividades completadas ÷ ${exigibles.length} exigibles a la fecha = ${pct} %`,
  };
}
