// Motor analítico en el cliente: sin servidor, funciona sin conexión y cada número es explicable.
// 1) Búsqueda en lenguaje natural: TF-IDF + similitud coseno.
// 2) Riesgo, eficiencia, costo-beneficio y tendencia (scoring ponderado + regresión lineal).
import type { Actividad, Informe, Operadora, Pieza, TipoTrabajo } from '../types/metro';
import { ETIQUETA_RESULTADO, ZONAS } from '../types/metro';
import { duracionMin } from './fechas';

// =====================================================================
// 1. Búsqueda en lenguaje natural
// =====================================================================

const STOPWORDS = new Set(
  ('a al algo ante bajo con contra cual cuales cuando de del desde donde durante e el ella en entre era es esa ese eso '
    + 'esta este esto fue ha han hay he la las le les lo los mas me mi muy no o para pero por que se sin sobre son su sus '
    + 'tambien un una uno unos unas y ya yo hubo tuvo tiene sido ser esta estan '
    // palabras que describen la petición, no el problema
    + 'dame dime muestra muestrame busca buscar quiero necesito encuentra ver listar fecha fechas informe informes '
    + 'registro registros reporte reportes ultimo ultima vez caso casos relacionado relacionados mantenimiento '
    + 'mantenimientos problema problemas realiza realizo')
    .split(' '),
);

/** Grupos de sinónimos técnicos. El primer término da nombre al concepto. */
const SINONIMOS: string[][] = [
  ['freno', 'frenado', 'frenar', 'balata', 'pastilla', 'zapata', 'bcu'],
  ['rodadura', 'rueda', 'bogie', 'boggie', 'llanta', 'eje', 'reperfilado', 'suspension'],
  ['energia', 'catenaria', 'subestacion', 'electrico', 'electricidad', 'pantografo', 'traccion', 'voltaje', 'corriente'],
  ['senalizacion', 'senal', 'baliza', 'enclavamiento', 'atp', 'ato', 'atc', 'semaforo'],
  ['via', 'circuito', 'aguja', 'cambiavia', 'riel', 'ocupacion', 'cv'],
  ['falla', 'fallo', 'averia', 'error', 'alerta', 'alarma', 'defecto', 'defectuoso', 'danado', 'detenido', 'detenida'],
  ['puerta', 'edcu', 'cerradura', 'cancela'],
  ['bombeo', 'bomba', 'pozo', 'boya', 'sonda', 'inundacion', 'agua'],
  ['ventilacion', 'ventilador', 'aire', 'compresor'],
  ['escalera', 'ascensor', 'pasamanos', 'electromecanico'],
  ['comunicacion', 'telecomunicacion', 'camara', 'cctv', 'video', 'fibra', 'radio', 'conexion'],
  ['desgaste', 'desgastado', 'gastado', 'fisura', 'rotura', 'roto'],
  ['ruido', 'chirrido', 'vibracion', 'golpe'],
];

export function quitarAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Singulariza de forma ligera (frenos→freno, señales→senal). */
function raiz(palabra: string): string {
  if (palabra.length > 4 && /(les|res|nes|des)$/.test(palabra)) return palabra.slice(0, -2);
  if (palabra.length > 3 && palabra.endsWith('s') && !palabra.endsWith('ss')) return palabra.slice(0, -1);
  return palabra;
}

export function tokenizar(texto: string): string[] {
  return quitarAcentos(texto.toLowerCase())
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(raiz)
    .filter((t) => !STOPWORDS.has(t));
}

const CONCEPTO = new Map<string, string>();
SINONIMOS.forEach((grupo) => grupo.forEach((t) => CONCEPTO.set(raiz(t), `~${grupo[0]}`)));

/** Cada término aporta su forma literal y, si existe, su concepto (peso algo menor). */
function frecuencias(terminos: string[], destino = new Map<string, number>(), peso = 1) {
  for (const t of terminos) {
    destino.set(t, (destino.get(t) ?? 0) + peso);
    const c = CONCEPTO.get(t);
    if (c) destino.set(c, (destino.get(c) ?? 0) + peso * 0.8);
  }
  return destino;
}

function vectorizar(tf: Map<string, number>, idf: Map<string, number>) {
  const v = new Map<string, number>();
  let norma = 0;
  tf.forEach((n, t) => {
    const w = idf.has(t) ? (1 + Math.log(Math.max(n, 1))) * idf.get(t)! : 0;
    if (w) {
      v.set(t, w);
      norma += w * w;
    }
  });
  norma = Math.sqrt(norma) || 1;
  v.forEach((w, t) => v.set(t, w / norma));
  return v;
}

export interface Coincidencia {
  posicion: number; // 1 = Top-1
  informe: Informe;
  similitud: number; // 0-1
  porcentaje: number; // 0-100
  terminos: string[]; // palabras de la consulta que explican la coincidencia
  motivo: string;
  /** Parte del informe que mejor explica la coincidencia (observación general o ítem/hallazgo del checklist). */
  fragmento?: { etiqueta: string; texto: string };
}

/** Partes indexadas por separado: la observación general y cada ítem del checklist con su hallazgo. */
export function fragmentosInforme(i: Informe): { etiqueta: string; texto: string }[] {
  return [
    ...(i.observaciones.trim() ? [{ etiqueta: 'Observación general', texto: i.observaciones }] : []),
    ...(i.checklist ?? []).map((c, n) => ({
      etiqueta: `Checklist ítem ${n + 1} · ${ETIQUETA_RESULTADO[c.resultado]}`,
      texto: `${c.descripcion}${c.hallazgo?.trim() ? ` — Hallazgo: ${c.hallazgo.trim()}` : ''}`,
    })),
  ];
}

function camposTexto(i: Informe): [string, number][] {
  const checklist = i.checklist ?? [];
  return [
    [i.nombre_pieza, 2],
    [i.id_pieza.replace(/_/g, ' '), 1],
    [i.observaciones, 1],
    [`${i.sistema ?? ''} ${i.zona ? ZONAS[i.zona] : ''}`, 1],
    [`${i.tipo_observacion ?? ''} ${i.tipo_trabajo ?? ''}`.replace(/_/g, ' '), 1],
    [i.operadora, 1],
    // Fecha del informe: «2026-11-04», «noviembre», «nov 2026» para preguntar por un turno concreto.
    [`${i.fecha} ${new Date(`${i.fecha}T12:00`).toLocaleString('es-EC', { month: 'long' })} ${i.fecha.slice(0, 4)}`, 0.5],
    // Cada ítem del checklist pesa poco (es el texto del plan); los hallazgos escritos en campo pesan más.
    [checklist.map((c) => c.descripcion).join(' '), 0.5],
    [checklist.map((c) => c.hallazgo ?? '').join(' '), 1.5],
  ];
}

/**
 * Devuelve las mejores coincidencias (Top-1 y Top-2). Si hay al menos 2 informes
 * siempre devuelve 2; una similitud de 0 se indica de forma explícita en el motivo.
 */
export function buscarInformes(consulta: string, informes: Informe[], k = 2): Coincidencia[] {
  if (!consulta.trim() || !informes.length) return [];

  const docs = informes.map((informe) => {
    const tf = new Map<string, number>();
    camposTexto(informe).forEach(([texto, peso]) => frecuencias(tokenizar(texto), tf, peso));
    return { informe, tf };
  });

  const df = new Map<string, number>();
  docs.forEach((d) => d.tf.forEach((_, t) => df.set(t, (df.get(t) ?? 0) + 1)));
  const idf = new Map<string, number>();
  df.forEach((n, t) => idf.set(t, Math.log((1 + docs.length) / (1 + n)) + 1));

  // Tolerancia a palabras incompletas ("catenar" → "catenaria").
  const vocabulario = [...df.keys()].filter((t) => !t.startsWith('~'));
  const originales = tokenizar(consulta).map((t) => {
    if (df.has(t) || CONCEPTO.has(t) || t.length < 5) return t;
    return vocabulario.find((v) => v.startsWith(t.slice(0, Math.max(5, t.length - 2)))) ?? t;
  });
  const q = vectorizar(frecuencias(originales), idf);

  return docs
    .map(({ informe, tf }) => {
      const d = vectorizar(tf, idf);
      let similitud = 0;
      q.forEach((w, t) => (similitud += w * (d.get(t) ?? 0)));
      const terminos = [...new Set(originales.filter((t) => d.has(t) || d.has(CONCEPTO.get(t) ?? '')))];
      return { informe, similitud: Math.min(1, similitud), terminos };
    })
    .sort((a, b) => b.similitud - a.similitud || b.informe.fecha.localeCompare(a.informe.fecha))
    .slice(0, k)
    .map((r, i) => {
      const exactos: string[] = [];
      const relacionados: string[] = [];
      const literales = new Set(camposTexto(r.informe).flatMap(([texto]) => tokenizar(texto)));
      r.terminos.forEach((t) => (literales.has(t) ? exactos : relacionados).push(t));
      const motivo = r.terminos.length
        ? [
            exactos.length && `Coincide: ${exactos.join(', ')}`,
            relacionados.length && `Términos relacionados con: ${relacionados.join(', ')}`,
          ].filter(Boolean).join(' · ')
        : 'Sin términos en común; se muestra por ser reciente';
      // Fragmento con más términos de la consulta (literal o por sinónimo).
      let fragmento: Coincidencia['fragmento'];
      let mejor = 0;
      for (const fr of fragmentosInforme(r.informe)) {
        const propios = new Set(tokenizar(fr.texto).flatMap((t) => [t, CONCEPTO.get(t) ?? t]));
        const puntos = originales.filter((t) => propios.has(t) || propios.has(CONCEPTO.get(t) ?? '')).length;
        if (puntos > mejor) [mejor, fragmento] = [puntos, fr];
      }
      return { posicion: i + 1, ...r, porcentaje: Math.round(r.similitud * 100), motivo, ...(fragmento ? { fragmento } : {}) };
    });
}

// =====================================================================
// 2. Riesgo, costos y eficiencia
// =====================================================================

/** SUPUESTOS editables por Ingeniería Industrial (USD). */
export const PARAMETROS = {
  tarifaHora: { CAF: 38, ALSTOM: 45, CFMQ: 30 } as Record<Operadora, number>,
  materiales: { preventivo: 60, correctivo: 220 } as Record<TipoTrabajo, number>,
  costoFallaEnServicio: { CAF: 2400, ALSTOM: 3200, CFMQ: 1500 } as Record<Operadora, number>,
  /** Valores para empresas importadas que no están en las tablas anteriores. */
  porDefecto: { tarifaHora: 35, costoFallaEnServicio: 2000 },
  pesoRiesgo: { desgaste: 0.6, fallas: 0.25, recencia: 0.15 },
  pesoEficiencia: { cumplimiento: 0.4, puntualidad: 0.35, calidad: 0.25 },
};

const limitar = (x: number, min = 0, max = 100) => Math.min(max, Math.max(min, x));
const redondear = (x: number) => Math.round(x * 100) / 100;

export function costoMantenimiento(duracion_min: number, tipo: TipoTrabajo, operadora: Operadora): number {
  const tarifa = PARAMETROS.tarifaHora[operadora] ?? PARAMETROS.porDefecto.tarifaHora;
  return redondear((duracion_min / 60) * tarifa + PARAMETROS.materiales[tipo]);
}

/** Ahorro = costo de la falla en servicio × probabilidad evitada (mayor cuanto más gastada la pieza). */
export function estimarAhorro(tipo: TipoTrabajo, operadora: Operadora, vidaRestante: number): number {
  const probabilidad = limitar(1 - vidaRestante / 100, 0.1, 0.9);
  const factor = tipo === 'preventivo' ? 1 : 0.4; // el correctivo ya llegó tarde
  const costoFalla = PARAMETROS.costoFallaEnServicio[operadora] ?? PARAMETROS.porDefecto.costoFallaEnServicio;
  return redondear(costoFalla * probabilidad * factor);
}

/** Riesgo 0-100. fallas = correctivos recientes; diasDesdeUltima = null si nunca falló. */
export function puntajeRiesgo(vidaRestante: number, fallas: number, diasDesdeUltima: number | null): number {
  const w = PARAMETROS.pesoRiesgo;
  const desgaste = limitar(100 - vidaRestante);
  const frecuencia = limitar((fallas / 3) * 100); // 3 o más eventos = recurrente
  const recencia = fallas && diasDesdeUltima !== null ? limitar(100 - (diasDesdeUltima / 90) * 100) : 0;
  const puntaje = w.desgaste * desgaste + w.fallas * frecuencia + w.recencia * recencia;
  // Una pieza en rojo nunca se reporta por debajo de riesgo alto.
  return Math.round(vidaRestante <= 30 ? Math.max(puntaje, 60) : puntaje);
}

export type NivelRiesgo = 'bajo' | 'medio' | 'alto' | 'critico';
export const nivelRiesgo = (p: number): NivelRiesgo => (p >= 75 ? 'critico' : p >= 55 ? 'alto' : p >= 35 ? 'medio' : 'bajo');

export interface RiesgoPieza {
  pieza: Pieza;
  puntaje: number;
  nivel: NivelRiesgo;
  fallas90d: number;
  recurrente: boolean;
  explicacion: string;
}

export function rankingRiesgo(piezas: Pieza[], informes: Informe[], hoy = new Date()): RiesgoPieza[] {
  return piezas
    .map((pieza) => {
      const dias = informes
        .filter((i) => i.id_pieza === pieza.id_pieza && i.tipo_trabajo === 'correctivo')
        .map((i) => Math.max(0, Math.floor((hoy.getTime() - new Date(`${i.fecha}T00:00`).getTime()) / 86400000)))
        .filter((d) => d <= 90);
      const puntaje = puntajeRiesgo(pieza.porcentaje_vida_util, dias.length, dias.length ? Math.min(...dias) : null);
      return {
        pieza,
        puntaje,
        nivel: nivelRiesgo(puntaje),
        fallas90d: dias.length,
        recurrente: dias.length >= 3,
        explicacion: `Vida útil restante ${pieza.porcentaje_vida_util}% · ${dias.length} correctivo(s) en 90 días`,
      };
    })
    .sort((a, b) => b.puntaje - a.puntaje);
}

export interface CostoBeneficio {
  costo: number;
  ahorro: number;
  ahorroNeto: number;
  relacionBC: number; // ahorro / costo
  roiPct: number;
}

export function analizarCostoBeneficio(informes: Informe[]): CostoBeneficio {
  const costo = redondear(informes.reduce((s, i) => s + i.costo_mantenimiento, 0));
  const ahorro = redondear(informes.reduce((s, i) => s + i.ahorro_estimado, 0));
  return {
    costo,
    ahorro,
    ahorroNeto: redondear(ahorro - costo),
    relacionBC: costo ? redondear(ahorro / costo) : 0,
    roiPct: costo ? Math.round(((ahorro - costo) / costo) * 100) : 0,
  };
}

export interface Eficiencia {
  indice: number; // 0-100
  cumplimiento: number;
  puntualidad: number;
  calidad: number;
  criterio: string;
}

/** Mide actividades exigibles (fecha <= hoy, sin canceladas). */
export function indiceEficiencia(actividades: Actividad[], informes: Informe[], hoy: string): Eficiencia {
  const exigibles = actividades.filter((a) => a.estado !== 'cancelada' && a.fecha <= hoy);
  const hechas = exigibles.filter((a) => a.estado === 'completada');
  const porActividad = new Map(informes.map((i) => [i.id_actividad, i]));
  const ejecutadas = hechas.flatMap((a) => {
    const informe = porActividad.get(a.id_actividad);
    return informe ? [{ a, informe }] : [];
  });
  const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

  const cumplimiento = exigibles.length ? (hechas.length / exigibles.length) * 100 : 0;
  const puntualidad = media(
    ejecutadas.map(({ a, informe }) => {
      const plan = a.hora_inicio_plan && a.hora_fin_plan ? duracionMin(a.hora_inicio_plan, a.hora_fin_plan) : 0;
      return plan && informe.duracion_min ? limitar((plan / informe.duracion_min) * 100) : 100;
    }),
  );
  const calidad = ejecutadas.length
    ? (ejecutadas.filter(({ informe }) => !['no_conformidad', 'riesgo_seguridad'].includes(informe.tipo_observacion ?? ''))
        .length / ejecutadas.length) * 100
    : 0;
  const w = PARAMETROS.pesoEficiencia;
  return {
    indice: Math.round(w.cumplimiento * cumplimiento + w.puntualidad * puntualidad + w.calidad * calidad),
    cumplimiento: Math.round(cumplimiento),
    puntualidad: Math.round(puntualidad),
    calidad: Math.round(calidad),
    criterio: `${w.cumplimiento * 100}% cumplimiento (${hechas.length}/${exigibles.length} actividades) + `
      + `${w.puntualidad * 100}% puntualidad (duración planificada/real) + `
      + `${w.calidad * 100}% calidad (trabajos sin no conformidad ni riesgo)`,
  };
}

// =====================================================================
// 3. Tendencia
// =====================================================================

export interface Regresion {
  pendiente: number;
  intercepto: number;
  r2: number;
}

/** Mínimos cuadrados sobre y(x) con x = 0, 1, 2... */
export function regresionLineal(y: number[]): Regresion {
  const n = y.length;
  if (n < 2) return { pendiente: 0, intercepto: y[0] ?? 0, r2: 0 };
  const mx = (n - 1) / 2;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  y.forEach((v, x) => {
    sxy += (x - mx) * (v - my);
    sxx += (x - mx) ** 2;
    syy += (v - my) ** 2;
  });
  const pendiente = sxy / sxx;
  return { pendiente, intercepto: my - pendiente * mx, r2: syy ? (sxy * sxy) / (sxx * syy) : 0 };
}

export interface ResumenMensual {
  mes: string; // YYYY-MM
  intervenciones: number;
  correctivos: number;
  costo: number;
  ahorro: number;
}

export function resumenMensual(informes: Informe[]): ResumenMensual[] {
  if (!informes.length) return [];
  const meses = new Map<string, ResumenMensual>();
  const ordenados = informes.map((i) => i.fecha.slice(0, 7)).sort();
  let [a, m] = ordenados[0].split('-').map(Number);
  const fin = ordenados[ordenados.length - 1];
  for (let mes = ordenados[0]; mes <= fin; ) {
    meses.set(mes, { mes, intervenciones: 0, correctivos: 0, costo: 0, ahorro: 0 });
    m === 12 ? ((a += 1), (m = 1)) : (m += 1);
    mes = `${a}-${String(m).padStart(2, '0')}`;
  }
  for (const i of informes) {
    const r = meses.get(i.fecha.slice(0, 7))!;
    r.intervenciones += 1;
    r.correctivos += i.tipo_trabajo === 'correctivo' ? 1 : 0;
    r.costo = redondear(r.costo + i.costo_mantenimiento);
    r.ahorro = redondear(r.ahorro + i.ahorro_estimado);
  }
  return [...meses.values()];
}

/** Proyección del siguiente mes. Excluye el mes en curso porque está incompleto. */
export function proyectar(informes: Informe[], campo: 'costo' | 'correctivos' | 'ahorro', mesActual: string) {
  const serie = resumenMensual(informes).filter((r) => r.mes < mesActual).map((r) => r[campo]);
  const reg = regresionLineal(serie);
  return {
    valor: Math.max(0, redondear(reg.intercepto + reg.pendiente * serie.length)),
    tendencia: reg.pendiente > 0.05 ? 'al alza' : reg.pendiente < -0.05 ? 'a la baja' : 'estable',
    confianza: serie.length >= 6 && reg.r2 >= 0.5 ? 'media' : 'baja',
    meses: serie.length,
    r2: redondear(reg.r2),
  };
}

// ---------------------------------------------------------------------
// Qué tiene cargado y entrenado Hermes (se muestra en su panel)
// ---------------------------------------------------------------------

export interface CapacidadesHermes {
  informes: number;
  itemsChecklist: number;
  hallazgos: number;
  vocabulario: number; // términos distintos indexados (TF-IDF)
  gruposSinonimos: number;
  terminosSinonimos: number;
  piezasRiesgo: number;
  operadoras: string[];
  desde?: string;
  hasta?: string;
}

export function capacidadesHermes(informes: Informe[], piezas: Pieza[]): CapacidadesHermes {
  const vocabulario = new Set<string>();
  let itemsChecklist = 0;
  let hallazgos = 0;
  for (const i of informes) {
    camposTexto(i).forEach(([t]) => tokenizar(t).forEach((x) => vocabulario.add(x)));
    itemsChecklist += i.checklist?.length ?? 0;
    hallazgos += (i.checklist ?? []).filter((c) => c.hallazgo?.trim()).length;
  }
  const fechas = informes.map((i) => i.fecha).sort();
  return {
    informes: informes.length, itemsChecklist, hallazgos, vocabulario: vocabulario.size,
    gruposSinonimos: SINONIMOS.length, terminosSinonimos: SINONIMOS.reduce((s, g) => s + g.length, 0),
    piezasRiesgo: piezas.length, operadoras: [...new Set(informes.map((i) => i.operadora))].sort(),
    desde: fechas[0], hasta: fechas[fechas.length - 1],
  };
}
