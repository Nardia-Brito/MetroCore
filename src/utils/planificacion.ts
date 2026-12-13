// Ingesta de la planificación mensual/semanal de cada empresa (PDF, Excel, CSV o JSON).
// 1) Se extraen filas (tabla con encabezados o, en PDF irregulares, línea a línea).
// 2) Cada fila se valida, se clasifica por empresa/sistema (SIR/recaudo se omite) y se vincula al catálogo.
// 3) Las actividades quedan "por asignar" en la bandeja del Supervisor, que solo elige al Operador o mantenedor.
import {
  ZONAS, esOperadoraOficial, type Actividad, type Operadora, type Pieza, type PlanMantenimiento, type Prioridad, type TipoTrabajo, type Zona,
} from '../types/metro';
import { inferirEmpresa, inferirZona, norm } from './importador';
import { aMinutos, fechaTurno } from './fechas';
import { generarChecklist } from './supervision';
import { tokenizar } from './mlEngine';
import { normalizarIdPieza } from './piezas';

export type FormatoPlan = 'PDF' | 'Excel' | 'CSV' | 'JSON';

/** Fila cruda del documento: celdas con encabezado (tabla) o una línea de texto (PDF irregular). */
export interface FilaCruda {
  n: number; // número de fila o línea en el documento (para los avisos)
  celdas?: Record<string, unknown>;
  texto: string;
}

export interface FilaPlan {
  n: number;
  texto: string;
  fecha?: string;
  hora_inicio?: string;
  hora_fin?: string;
  descripcion: string;
  sistema?: string;
  equipo?: string;
  zona?: Zona;
  empresa?: string;
  prioridad?: Prioridad;
  tipo?: TipoTrabajo;
  ocupa_via?: boolean;
  requiere_corte_energia?: boolean;
  requiere_energia?: boolean;
}

export interface ResultadoPlanificacion {
  documento: string;
  formato: FormatoPlan;
  filasLeidas: number;
  actividades: Actividad[];
  porOperadora: Record<string, number>;
  omitidas: { n: number; motivo: string }[];
  avisos: string[]; // resumen general (las filas con dudas también llevan sus avisos propios)
}

// ---------------------------------------------------------------------
// Lectura de archivos
// ---------------------------------------------------------------------

export async function leerDocumentoPlan(archivo: File): Promise<{ formato: FormatoPlan; filas: FilaCruda[] }> {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith('.pdf') || archivo.type === 'application/pdf') {
    return { formato: 'PDF', filas: filasDesdeLineas(await lineasDePDF(archivo)) };
  }
  if (nombre.endsWith('.json')) {
    const datos: unknown = JSON.parse(await archivo.text());
    const lista = Array.isArray(datos) ? datos
      : (datos as { actividades?: unknown[]; planificacion?: unknown[] }).actividades
        ?? (datos as { planificacion?: unknown[] }).planificacion;
    if (!Array.isArray(lista)) throw new Error('El JSON debe ser una lista de actividades o { "actividades": [...] }');
    return { formato: 'JSON', filas: lista.map((c, i) => celdasAFila(c as Record<string, unknown>, i + 1)) };
  }
  if (nombre.endsWith('.csv') || nombre.endsWith('.xlsx') || nombre.endsWith('.xls')) {
    const XLSX = await import('xlsx');
    const esCSV = nombre.endsWith('.csv');
    const libro = esCSV
      ? XLSX.read(await archivo.text(), { type: 'string', raw: true })
      : XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true });
    const filas = libro.SheetNames.flatMap((h) => XLSX.utils.sheet_to_json<Record<string, unknown>>(libro.Sheets[h], { defval: '' }));
    return { formato: esCSV ? 'CSV' : 'Excel', filas: filas.map((c, i) => celdasAFila(c, i + 2)) };
  }
  throw new Error('Formato no admitido. Usa PDF, Excel (.xlsx), CSV o JSON.');
}

const celdasAFila = (celdas: Record<string, unknown>, n: number): FilaCruda => ({
  n, celdas, texto: Object.values(celdas).map((v) => (v instanceof Date ? v.toISOString() : String(v ?? ''))).join(' ').trim(),
});

/** Texto del PDF agrupado en líneas; las columnas separadas por un hueco amplio quedan separadas por tabulador. */
async function lineasDePDF(archivo: File): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) });
  const doc = await tarea.promise;
  const lineas: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pagina = await doc.getPage(p);
    const contenido = await pagina.getTextContent();
    const piezas: { x: number; y: number; ancho: number; texto: string }[] = [];
    for (const item of contenido.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      piezas.push({ x: item.transform[4], y: item.transform[5], ancho: item.width, texto: item.str });
    }
    // Agrupa por línea base (tolerancia de 3 pt) de arriba hacia abajo.
    piezas.sort((a, b) => b.y - a.y || a.x - b.x);
    const grupos: (typeof piezas)[] = [];
    for (const pz of piezas) {
      const g = grupos.find((x) => Math.abs(x[0].y - pz.y) <= 3);
      if (g) g.push(pz);
      else grupos.push([pz]);
    }
    for (const g of grupos) {
      g.sort((a, b) => a.x - b.x);
      let linea = '';
      let finAnterior = -Infinity;
      for (const pz of g) {
        const hueco = pz.x - finAnterior;
        linea += linea ? (hueco > 12 ? '\t' : hueco > 1 ? ' ' : '') + pz.texto : pz.texto;
        finAnterior = pz.x + pz.ancho;
      }
      lineas.push(linea.trim());
    }
  }
  await tarea.destroy();
  if (!lineas.some(Boolean)) {
    throw new Error('El PDF no contiene texto seleccionable (parece escaneado). Carga una versión con texto o un Excel/CSV, o crea las tareas a mano en la bandeja.');
  }
  return lineas;
}

const ENCABEZADOS = /fecha|hora|inicio|actividad|descripcion|tarea|trabajo|sistema|equipo|estacion|zona|empresa/;

/** Si el PDF trae una tabla con encabezados, se usan como columnas; si no, cada línea se analiza sola. */
export function filasDesdeLineas(lineas: string[]): FilaCruda[] {
  const iEnc = lineas.findIndex((l) => {
    const celdas = l.split('\t').map(norm);
    return celdas.length >= 3 && celdas.filter((c) => ENCABEZADOS.test(c)).length >= 3;
  });
  const cabecera = iEnc >= 0 ? lineas[iEnc].split('\t').map((c) => c.trim()) : null;
  return lineas.flatMap((texto, i) => {
    if (!texto.trim() || i === iEnc) return [];
    const celdas = texto.split('\t').map((c) => c.trim());
    if (cabecera && celdas.length === cabecera.length) {
      return [{ n: i + 1, texto: celdas.join(' '), celdas: Object.fromEntries(cabecera.map((k, j) => [k, celdas[j]])) }];
    }
    return [{ n: i + 1, texto: celdas.join(' ') }];
  });
}

// ---------------------------------------------------------------------
// Interpretación de cada fila
// ---------------------------------------------------------------------

const clave = (s: string) => norm(s).replace(/_+/g, ' ');

function lector(celdas: Record<string, unknown> | undefined) {
  const claves = new Map(Object.keys(celdas ?? {}).map((k) => [clave(k), k]));
  return (...nombres: string[]): string => {
    if (!celdas) return '';
    for (const n of nombres) {
      const k = claves.get(clave(n));
      const v = k === undefined ? undefined : celdas[k];
      if (v instanceof Date) return v.toISOString();
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    }
    return '';
  };
}

/** "2026-12-10", "10/12/2026", "10-12-26" o número de serie de Excel → AAAA-MM-DD (día/mes, uso en Ecuador). */
export function normalizarFecha(v: string): string | undefined {
  const s = v.trim();
  let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(s);
  if (m) {
    let [d, mes] = [Number(m[1]), Number(m[2])];
    if (mes > 12 && d <= 12) [d, mes] = [mes, d];
    const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    if (mes < 1 || mes > 12 || d < 1 || d > 31) return undefined;
    return `${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const fecha = new Date(Math.round((Number(s) - 25569) * 86400000));
    return fecha.toISOString().slice(0, 10);
  }
  return undefined;
}

const hora = (h: string) => {
  const m = /(\d{1,2})\s*[:hH.]\s*(\d{2})/.exec(h);
  if (!m) return undefined;
  const v = `${m[1].padStart(2, '0')}:${m[2]}`;
  return Number.isNaN(aMinutos(v)) ? undefined : v;
};

function horasDe(texto: string): [string | undefined, string | undefined] {
  const rango = /(\d{1,2}\s*[:hH.]\s*\d{2})\s*(?:-|–|—|a|al|hasta)\s*(\d{1,2}\s*[:hH.]\s*\d{2})/.exec(texto);
  if (rango) return [hora(rango[1]), hora(rango[2])];
  const sueltas = [...texto.matchAll(/\b\d{1,2}:\d{2}\b/g)].map((x) => hora(x[0]));
  return [sueltas[0], sueltas[1]];
}

function zonaEnTexto(texto: string): Zona | undefined {
  const t = norm(texto);
  if (t.includes('talleres') || t.includes('cocheras')) return 'TYC';
  for (const [codigo, nombre] of Object.entries(ZONAS) as [Zona, string][]) if (t.includes(norm(nombre))) return codigo;
  const m = /\b(?:estacion|zona)\s+([a-z]{2,3})\b/.exec(t);
  return m && m[1].toUpperCase() in ZONAS ? (m[1].toUpperCase() as Zona) : undefined;
}

const EMPRESAS_EXPLICITAS = /\b(CAF|ALSTOM|CFMQ)\b/;

export function interpretarFila(f: FilaCruda): FilaPlan {
  const c = lector(f.celdas);
  const texto = f.texto;
  const [hi, hf] = horasDe(texto);
  const fecha = normalizarFecha(c('fecha', 'fecha programada', 'dia', 'fecha inicio')) ?? normalizarFecha(texto);
  const sistema = c('sistema', 'subsistema', 'especialidad');
  const equipo = c('equipo', 'pieza', 'elemento', 'activo', 'objeto', 'id_pieza');
  const zonaTxt = c('zona', 'estacion', 'estación', 'ubicacion', 'ubicación');
  let descripcion = c('descripcion', 'descripción', 'actividad', 'tarea', 'trabajo', 'detalle');
  if (!descripcion) {
    descripcion = texto
      .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ')
      .replace(/(\d{1,2}\s*[:hH.]\s*\d{2})\s*(?:-|–|—|a|al|hasta)\s*(\d{1,2}\s*[:hH.]\s*\d{2})|\b\d{1,2}:\d{2}\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  const empresaCol = c('empresa', 'operadora', 'contratista', 'mantenedor').toUpperCase();
  const prioridadTxt = norm(c('prioridad') || texto);
  const tipoTxt = norm(c('tipo', 'tipo de trabajo', 'tipo trabajo') || texto);
  const t = norm(texto);
  return {
    n: f.n,
    texto,
    fecha,
    hora_inicio: hora(c('hora inicio', 'hora_inicio', 'inicio', 'desde')) ?? hi,
    hora_fin: hora(c('hora fin', 'hora_fin', 'fin', 'hasta')) ?? hf,
    descripcion,
    sistema: sistema || undefined,
    equipo: equipo || undefined,
    zona: (zonaTxt ? inferirZona(zonaTxt) : undefined) ?? zonaEnTexto(texto),
    empresa: empresaCol || EMPRESAS_EXPLICITAS.exec(texto.toUpperCase())?.[1],
    prioridad: /\b(alta|urgente|critic)/.test(prioridadTxt) ? 'alta' : /\bbaja\b/.test(prioridadTxt) ? 'baja' : 'media',
    tipo: /correctiv/.test(tipoTxt) ? 'correctivo' : 'preventivo',
    ocupa_via: /ocupa(cion)?( de)? (la )?via|en via|trabajo en via|via ocupada/.test(t) || /^(si|x|true|1)$/.test(norm(c('ocupa via', 'ocupa_via'))),
    requiere_corte_energia: /corte de (energia|tension)|desenergiz|sin tension|consignacion/.test(t) || /^(si|x|true|1)$/.test(norm(c('corte energia', 'requiere_corte_energia', 'corte'))),
    requiere_energia: /energizad|con tension|requiere energia/.test(t) || /^(si|x|true|1)$/.test(norm(c('requiere energia', 'requiere_energia'))),
  };
}

/** ¿La línea describe un trabajo? Descarta títulos, totales, pies de página y encabezados repetidos. */
function pareceActividad(f: FilaPlan, tabla: boolean): boolean {
  if (tabla) return f.descripcion.length >= 3;
  const tieneTiempo = !!(f.fecha || f.hora_inicio);
  const palabras = tokenizar(f.descripcion).length;
  return tieneTiempo ? palabras >= 2 : palabras >= 4 && !!(f.empresa || f.sistema || f.zona);
}

// ---------------------------------------------------------------------
// Clasificación y traducción a actividades
// ---------------------------------------------------------------------

const RECAUDO = /\bsir\b|recaudo|validador|boleteria|tarjeta ciudadana|\batm\b|\bpos\b/;

function hash(s: string): string {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36).toUpperCase();
}

/** Pieza del catálogo más parecida al texto de la fila (por id, nombre y sistema). */
function vincularPieza(f: FilaPlan, piezas: Pieza[]): Pieza | undefined {
  const texto = `${f.equipo ?? ''} ${f.sistema ?? ''} ${f.descripcion}`;
  const idLiteral = normalizarIdPieza(f.equipo ?? '');
  const exacta = piezas.find((p) => p.id_pieza === idLiteral);
  if (exacta) return exacta;
  const terminos = new Set(tokenizar(texto));
  let mejor: { p: Pieza; puntos: number } | undefined;
  for (const p of piezas) {
    const propios = new Set(tokenizar(`${p.nombre_visible} ${p.sistema} ${p.id_pieza.replace(/_\d+$/, '').replace(/_/g, ' ')}`));
    let puntos = 0;
    terminos.forEach((t) => propios.has(t) && puntos++);
    if (f.zona && p.zona === f.zona) puntos += 0.5;
    if (!mejor || puntos > mejor.puntos) mejor = { p, puntos };
  }
  return mejor && mejor.puntos >= 2 ? mejor.p : undefined;
}

export interface OpcionesClasificacion {
  documento: string;
  formato: FormatoPlan;
  /** Operadora del supervisor que carga (null = Administrativo, clasifica entre todas). */
  operadoraDestino: Operadora | null;
  piezas: Pieza[];
  planes: PlanMantenimiento[];
  hoy?: string;
}

export function clasificarPlanificacion(filas: FilaCruda[], o: OpcionesClasificacion): ResultadoPlanificacion {
  const hoy = o.hoy ?? fechaTurno();
  const omitidas: ResultadoPlanificacion['omitidas'] = [];
  const actividades: Actividad[] = [];
  const vistos = new Set<string>();
  const tabla = filas.some((f) => f.celdas);
  let sinEmpresaAsumidas = 0;

  for (const cruda of filas) {
    const f = interpretarFila(cruda);
    if (!pareceActividad(f, !!cruda.celdas)) continue; // títulos y notas: no cuentan como omitidas

    const textoNorm = norm(`${f.sistema ?? ''} ${f.equipo ?? ''} ${f.descripcion}`);
    let empresa: string | null | 'fuera' = f.empresa ? f.empresa.toUpperCase().trim() : inferirEmpresa(f.sistema ?? '', f.equipo ?? '', f.descripcion);
    if (RECAUDO.test(textoNorm)) empresa = 'fuera';
    if (empresa === 'fuera') {
      omitidas.push({ n: f.n, motivo: 'SIR / recaudo: fuera del alcance de mantenimiento ferroviario' });
      continue;
    }
    if (empresa && !esOperadoraOficial(empresa)) {
      omitidas.push({ n: f.n, motivo: `Empresa «${empresa}» no es operadora de MetroCore (CAF, ALSTOM o CFMQ)` });
      continue;
    }
    const avisos: string[] = [];
    if (!empresa) {
      if (!o.operadoraDestino) {
        omitidas.push({ n: f.n, motivo: 'No se reconoce la empresa ni el sistema; agrega una columna «Empresa»' });
        continue;
      }
      empresa = o.operadoraDestino;
      sinEmpresaAsumidas++;
      avisos.push(`Empresa no detectada: se asume ${empresa} (documento cargado por su supervisor)`);
    }

    const piezasEmpresa = o.piezas.filter((p) => p.operadora === empresa);
    const pieza = vincularPieza(f, piezasEmpresa);
    const plan = o.planes.find((p) => p.operadora === empresa && pieza && p.sistema === pieza.sistema)
      ?? o.planes.find((p) => p.operadora === empresa && f.sistema && norm(p.sistema) === norm(f.sistema));
    const zona = f.zona ?? pieza?.zona;

    if (!f.fecha) avisos.push(`Sin fecha: se programó para hoy (${hoy})`);
    if (!f.hora_inicio || !f.hora_fin) avisos.push('Falta hora de inicio o fin');
    if (f.hora_inicio && f.hora_inicio === f.hora_fin) avisos.push('Hora de inicio y fin iguales');
    if (!zona) avisos.push('Sin estación/zona identificable');
    if (!pieza) avisos.push('Equipo no vinculado al catálogo de piezas');
    if (f.fecha && f.fecha < hoy) avisos.push(`Fecha pasada (${f.fecha})`);
    if (f.descripcion.length < 8) avisos.push('Descripción muy corta');

    const fecha = f.fecha ?? hoy;
    const clave = `${empresa}|${fecha}|${f.hora_inicio ?? ''}|${norm(f.descripcion)}`;
    if (vistos.has(clave)) {
      omitidas.push({ n: f.n, motivo: 'Fila duplicada en el documento' });
      continue;
    }
    vistos.add(clave);

    const idEquipo = pieza?.id_pieza
      ?? (normalizarIdPieza(norm(f.equipo || f.sistema || 'equipo')).replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'equipo');
    actividades.push({
      id_actividad: `PLN-${empresa.replace(/[^A-Z0-9]/g, '')}-${hash(clave)}`,
      operadora: empresa,
      operador_asignado: '',
      turno_horario: '22:00-06:00',
      break_horario: '02:00-02:30',
      id_pieza: idEquipo,
      nombre_pieza: pieza?.nombre_visible ?? (f.equipo || f.sistema || 'Equipo por definir'),
      descripcion: f.descripcion,
      estado: 'pendiente',
      fecha,
      tipo_trabajo: f.tipo,
      prioridad: pieza?.estado_semaforo === 'rojo' ? 'alta' : f.prioridad,
      zona,
      hora_inicio_plan: f.hora_inicio,
      hora_fin_plan: f.hora_fin,
      ocupa_via: f.ocupa_via || plan?.ocupa_via || false,
      requiere_corte_energia: f.requiere_corte_energia || plan?.requiere_corte_energia || false,
      requiere_energia: f.requiere_energia ?? false,
      id_plan: plan?.id_plan,
      checklist: plan ? generarChecklist(plan) : undefined,
      firmas: [],
      origen: 'plan',
      documento_origen: o.documento,
      avisos_importacion: avisos,
    });
  }

  const porOperadora: Record<string, number> = {};
  actividades.forEach((a) => (porOperadora[a.operadora] = (porOperadora[a.operadora] ?? 0) + 1));
  const avisos: string[] = [];
  const conDudas = actividades.filter((a) => a.avisos_importacion?.length).length;
  if (conDudas) avisos.push(`${conDudas} actividad(es) con datos incompletos o inconsistentes: revísalas en la bandeja antes de asignar.`);
  if (sinEmpresaAsumidas) avisos.push(`${sinEmpresaAsumidas} fila(s) sin empresa reconocible se asignaron a ${o.operadoraDestino}.`);
  if (o.operadoraDestino) {
    const ajenas = actividades.filter((a) => a.operadora !== o.operadoraDestino).length;
    if (ajenas) avisos.push(`${ajenas} actividad(es) de otras empresas se enviaron a la bandeja de su propio supervisor.`);
  }
  if (!actividades.length && !omitidas.length) {
    avisos.push(tabla
      ? 'No se encontraron filas con actividades. Revisa que la tabla tenga columnas de fecha, hora y descripción.'
      : 'No se reconocieron actividades en el texto. Cada línea debe tener fecha u horario y la descripción del trabajo.');
  }
  return { documento: o.documento, formato: o.formato, filasLeidas: filas.length, actividades, porOperadora, omitidas, avisos };
}

/** Plantilla CSV para que cada empresa entregue su planificación con columnas reconocibles. */
export const PLANTILLA_PLANIFICACION_CSV = '﻿' + [
  'fecha,hora_inicio,hora_fin,empresa,sistema,equipo,estacion,descripcion,prioridad,tipo,ocupa_via,corte_energia,requiere_energia',
  '2026-12-12,23:30,01:30,CAF,Freno,freno_01,Talleres y Cocheras,Inspección mensual del sistema de freno UT-05,media,preventivo,no,si,no',
  '2026-12-12,00:30,02:00,ALSTOM,Detección de tren,circuito_via_01,La Magdalena,Verificación de circuito de vía CVMA113,media,preventivo,si,no,si',
  '2026-12-13,23:15,01:00,CFMQ,Energía de tracción,subestacion_01,La Magdalena,Termografía de celdas de subestación,alta,preventivo,no,si,no',
  '2026-12-13,02:00,04:00,CFMQ,Bombeo,bomba_01,Morán Valverde,Mantenimiento de pozo de bombeo PB1-MV,media,preventivo,no,no,no',
].join('\r\n');
