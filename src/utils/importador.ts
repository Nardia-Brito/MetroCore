// Importación en caliente de Excel/CSV/JSON y exportación para Power BI.
// Formatos reconocidos:
//  1) Excel oficial del reto (hojas "AVISOS DE FALLA" u "OT"): se infiere la empresa por Sistema / Clase elemento.
//  2) historial_mantenimientos.csv (plantilla de Industrial).
//  3) catalogo_metro.json / .csv (plantilla de Mecánica).
import type { WorkSheet } from 'xlsx';
import { ZONAS, esOperadoraOficial, type Actividad, type Informe, type Prioridad, type TipoTrabajo, type Zona } from '../types/metro';
import { guardarLote, importarCatalogo } from '../services/metroService';
import { costoMantenimiento, estimarAhorro, puntajeRiesgo, quitarAcentos } from './mlEngine';
import { duracionMin, fechaLocal, horaLocal } from './fechas';
import { normalizarIdPieza } from './piezas';
import { anonimizarTexto } from './anonimizar';

export interface ResultadoImportacion {
  formato: string;
  informes: number;
  actividades: number;
  piezas: number;
  omitidas: number;
  operadoras: string[];
  avisos: string[];
}

type Fila = Record<string, unknown>;

export const norm = (s: string) => quitarAcentos(String(s)).toLowerCase().replace(/\s+/g, ' ').trim();

/** Lee una columna tolerando acentos, mayúsculas y espacios en el encabezado. */
function lector(fila: Fila) {
  const claves = new Map(Object.keys(fila).map((k) => [norm(k), k]));
  return (...nombres: string[]): unknown => {
    for (const n of nombres) {
      const k = claves.get(norm(n));
      if (k !== undefined && fila[k] !== '' && fila[k] !== null && fila[k] !== undefined) return fila[k];
    }
    return undefined;
  };
}

const texto = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

// ---------- Empresa responsable ----------

/** Sistema / clase de elemento → empresa. El orden importa: la primera regla que coincide gana. */
const REGLAS_EMPRESA: [RegExp, string][] = [
  [/material rodante|^tren\b|\but-?\d+|bogie|pantografo|freno|rodadura|rueda|compresor|neumatica|edcu/, 'CAF'],
  [/senalizacion|\batc\b|\batp\b|\bato\b|circuito de via|aguja|enclavamiento|software trafico|baliza|cbtc/, 'ALSTOM'],
  [/^energia|subestacion|media tension|alta tension|rectificador|sistema electrico|catenaria/, 'CFMQ'],
  [/infraestructura|telecom|comunicacion|ilumin|escalera|ascensor|bomba|bombeo|pozo|bateria|ventila|cctv|camara|pci|climatiz|puerta|tunel|control de acceso|informacion al viajero|cuadro|teleindicador|via\b|electromecan/, 'CFMQ'],
];
/** SIR = recaudo (ATM, validadores, POS): fuera del alcance de mantenimiento ferroviario. */
const FUERA_DE_ALCANCE = /^sir\b|recaudo|^atm$|^pos$|validador|datafono|cash today|software sir/;

export function inferirEmpresa(...pistas: string[]): string | null | 'fuera' {
  const limpias = pistas.map(norm).filter(Boolean);
  if (limpias.some((p) => FUERA_DE_ALCANCE.test(p))) return 'fuera';
  for (const p of limpias) for (const [re, empresa] of REGLAS_EMPRESA) if (re.test(p)) return empresa;
  return null;
}

/**
 * Código de equipo del EOMMT (MchCode, p. ej. CTCGN0GENSENF01338): las letras 10-13 dan el subsistema.
 * SENF = señalización (ALSTOM), MROM = material rodante (CAF), SIRS = recaudo (fuera de alcance);
 * el resto de códigos son instalaciones de la red (infraestructura, energía, escaleras…) → CFMQ.
 */
export function empresaPorCodigo(mchCode: string): string | null | 'fuera' {
  const sub = String(mchCode).trim().toUpperCase().slice(9, 13);
  if (!/^[A-Z]{4}$/.test(sub)) return null;
  if (sub === 'SENF') return 'ALSTOM';
  if (sub === 'MROM') return 'CAF';
  if (sub.startsWith('SIR')) return 'fuera';
  return 'CFMQ';
}

/** "Semana 2644" / 2644 (formato EOMMT: AA + semana ISO) → lunes de esa semana. */
export function fechaDeSemana(v: unknown): Date | null {
  const m = /(\d{2})(\d{2})\s*$/.exec(String(v ?? '').trim());
  if (!m) return null;
  const anio = 2000 + Number(m[1]);
  const semana = Number(m[2]);
  if (semana < 1 || semana > 53) return null;
  const enero4 = new Date(anio, 0, 4);
  const lunes1 = new Date(anio, 0, 4 - ((enero4.getDay() + 6) % 7));
  return new Date(lunes1.getFullYear(), lunes1.getMonth(), lunes1.getDate() + (semana - 1) * 7, 8, 0);
}

// ---------- Fechas y zonas ----------

function aFecha(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    // Número de serie de Excel (días desde 1899-12-30) interpretado en hora local.
    const ms = Math.round((v - 25569) * 86400000);
    const utc = new Date(ms);
    return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes());
  }
  const s = texto(v);
  if (!s) return null;
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?$/.exec(s);
  if (m) {
    let [a, b] = [Number(m[1]), Number(m[2])];
    if (a > 12) [a, b] = [b, a]; // D/M/A
    let h = Number(m[4] ?? 0);
    const ampm = m[7]?.toLowerCase();
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    const d = new Date(Number(m[3]), a - 1, b, h, Number(m[5] ?? 0));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * En el Excel oficial conviven textos "M/D/AAAA" y celdas de fecha reales que Excel guardó con
 * día y mes intercambiados (1 nov → 11 ene). Si al intercambiarlos la fecha queda más cerca de la
 * referencia de la misma fila (fecha del aviso), se corrige.
 */
function corregirDiaMes(d: Date | null, referencia: Date | null): Date | null {
  if (!d || !referencia || d.getDate() > 12) return d;
  const invertida = new Date(d.getFullYear(), d.getDate() - 1, d.getMonth() + 1, d.getHours(), d.getMinutes());
  const dist = (x: Date) => Math.abs(x.getTime() - referencia.getTime());
  return dist(invertida) < dist(d) ? invertida : d;
}

const ZONA_POR_NOMBRE = new Map<string, Zona>(
  (Object.entries(ZONAS) as [Zona, string][]).map(([codigo, nombre]) => [norm(nombre), codigo]),
);

export function inferirZona(ubicacion: string): Zona | undefined {
  const u = norm(ubicacion).replace(/^estacion /, '');
  if (!u) return undefined;
  if (u.includes('talleres') || u.includes('cocheras')) return 'TYC';
  if ((u.toUpperCase() as Zona) in ZONAS) return u.toUpperCase() as Zona;
  for (const [nombre, codigo] of ZONA_POR_NOMBRE) if (u.includes(nombre)) return codigo;
  return undefined;
}

const isoLocal = (d: Date) => `${fechaLocal(d)}T${horaLocal(d)}`;

const prioridadDe = (v: string): Prioridad => {
  const p = norm(v);
  return p.startsWith('alt') ? 'alta' : p.startsWith('baj') ? 'baja' : 'media';
};
const tipoDe = (v: string): TipoTrabajo => (norm(v).startsWith('prev') ? 'preventivo' : 'correctivo');

// ---------- Excel oficial (avisos de falla / órdenes de trabajo) ----------

interface HojaOficial { hoja: string; filas: Fila[] }

/**
 * Importa el Excel semanal del EOMMT. Si trae "AVISOS DE FALLA" y "OT", se cruzan por N° OT:
 * el aviso manda (tiene fecha y sistema) y de la hoja OT se suman solo las órdenes que no están en avisos.
 */
function importarOrdenes(hojas: HojaOficial[]): ResultadoImportacion {
  const informes: Informe[] = [];
  const actividades: Actividad[] = [];
  const vistos = new Set<string>();
  const conteo = { fuera: 0, sinEmpresa: 0, duplicadas: 0, sinFecha: 0, cruzadas: 0, vacias: 0, porSemana: 0 };
  const porEmpresa: Record<string, number> = {};
  const filas = hojas.flatMap(({ hoja, filas: f }) => f.map((fila, i) => ({ fila, hoja, i })));
  const sistemasDesconocidos = new Map<string, number>();
  const hoy = new Date();

  // Referencia global: mediana de las fechas escritas como texto (sin ambigüedad de día/mes).
  const textuales = filas
    .flatMap((f) => {
      const c = lector(f.fila);
      return [c('Fecha y hora de falla'), c('Fecha y hora inicio')].filter((v) => typeof v === 'string');
    })
    .map(aFecha)
    .filter((d): d is Date => d !== null)
    .map((d) => d.getTime())
    .sort((a, b) => a - b);
  const mediana = textuales.length ? new Date(textuales[Math.floor(textuales.length / 2)]) : null;

  filas.forEach(({ fila, hoja, i }, n) => {
    const c = lector(fila);
    const ot = texto(c('N° OT', 'No OT', 'Nro OT', 'OT', 'WoNo'));
    const sistema = texto(c('Sistema'));
    const clase = texto(c('Clase elemento', 'ItemClassDescr'));
    if (!ot && !sistema && !clase && !texto(c('Desc. breve falla'))) return void conteo.vacias++; // filas en blanco del Excel
    // Primero se cruza por N° OT, para que una orden repetida entre hojas no se cuente dos veces.
    const id = ot ? `XLS-OT-${ot}` : `XLS-${hoja.replace(/\W+/g, '')}-${i + 2}`;
    if (vistos.has(id)) return void (n < hojas[0].filas.length ? conteo.duplicadas++ : conteo.cruzadas++);
    vistos.add(id);
    const explicita = texto(c('Empresa', 'Operadora', 'Contratista', 'Mantenedor')).toUpperCase();
    const organizacion = norm(texto(c('ORGANIZACIÓN', 'Organización')));
    const falla = texto(c('Fallas'));
    // La ficha pasa a ALSTOM el deslizamiento taco-fase que el Metro registra en infraestructura (es de circuitos de vía).
    const tacoFase = /taco.?fase/.test(norm(`${falla} ${texto(c('Desc. breve falla'))}`));
    const empresa = explicita
      || (organizacion === 'sir' ? 'fuera' : null)
      || (tacoFase ? 'ALSTOM' : null)
      || inferirEmpresa(sistema, clase, texto(c('Objeto', 'MchCodeDescription')))
      || empresaPorCodigo(texto(c('MchCode')));
    if (empresa === 'fuera') return void conteo.fuera++;
    if (empresa && !esOperadoraOficial(empresa)) return void conteo.fuera++; // solo CAF, ALSTOM y CFMQ
    if (!empresa) {
      conteo.sinEmpresa++;
      const k = sistema || clase || '(vacío)';
      sistemasDesconocidos.set(k, (sistemasDesconocidos.get(k) ?? 0) + 1);
      return;
    }

    // Los textos son fiables; las celdas Date pueden traer día y mes intercambiados.
    const leerFecha = (v: unknown, ref: Date | null) => (v instanceof Date ? corregirDiaMes(aFecha(v), ref ?? mediana) : aFecha(v));
    // La hoja OT no trae la hora del aviso: se usa el lunes de su semana EOMMT ("Semana 2644").
    const semana = fechaDeSemana(c('SEMANA EOMMT', 'Semana Fin', 'Semana'));
    const avisoExacto = leerFecha(c('Fecha y hora de falla'), semana ?? mediana);
    const aviso = avisoExacto ?? semana ?? leerFecha(c('Mes', 'LatestFinish'), mediana);
    if (!avisoExacto && semana) conteo.porSemana++;
    const inicio = leerFecha(c('Fecha y hora inicio'), aviso);
    const fin = leerFecha(c('Fecha y hora fin'), inicio ?? aviso);
    const referencia = inicio ?? aviso;
    if (!referencia) return void conteo.sinFecha++;
    porEmpresa[empresa] = (porEmpresa[empresa] ?? 0) + 1;

    // En "AVISOS DE FALLA" la clase es el tipo de falla; el equipo real está en "Objeto".
    const objeto = texto(c('Objeto', 'MchCodeDescription'));
    const id_pieza = normalizarIdPieza(quitarAcentos(objeto || clase || sistema || 'equipo').toLowerCase())
      .replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'equipo';
    const nombre_pieza = objeto || clase || sistema;
    const prioridadTxt = texto(c('Prioridad'));
    // "MNTO. PREVENTIVO" llega en la columna Prioridad con Tipo Trabajo vacío.
    const tipo = /prev/.test(norm(prioridadTxt)) ? 'preventivo' : tipoDe(texto(c('Tipo Trabajo', 'Tipo de trabajo', 'WorkTypeId')));
    const zona = inferirZona(texto(c('Ubicación', 'ObjectSiteDesc')));
    // AVISOS DE FALLA trae dos columnas «Estado»: la segunda (Estado_1) es la completa; la primera viene vacía en muchas filas.
    const estadoTxt = norm(`${texto(c('Estado_1')) || texto(c('Estado'))} ${texto(c('Estado AF'))}`);
    // Los textos libres se anonimizan al importar: sin nombres, correos personales ni códigos de personal.
    const breve = anonimizarTexto(texto(c('Desc. breve falla')) || texto(c('Fallas')));
    const detalle = anonimizarTexto(texto(c('Desc. detallada de falla')));
    const trabajo = anonimizarTexto(texto(c('Descripción Trabajo')));
    const descripcion = breve || detalle || `${tipo} en ${nombre_pieza}`;
    const fecha = fechaLocal(referencia);
    const completada = Boolean(inicio && fin && fin >= inicio);
    const estado: Actividad['estado'] = completada ? 'completada' : estadoTxt.includes('cancel') ? 'cancelada' : 'pendiente';

    actividades.push({
      id_actividad: id,
      operadora: empresa,
      operador_asignado: 'IMPORTADO',
      turno_horario: '22:00-06:00',
      break_horario: '02:00-02:30',
      id_pieza,
      nombre_pieza,
      descripcion,
      estado,
      fecha,
      tipo_trabajo: tipo,
      prioridad: tipo === 'preventivo' && /prev/.test(norm(prioridadTxt)) ? 'baja' : prioridadDe(prioridadTxt),
      zona,
      hora_inicio_plan: inicio ? horaLocal(inicio) : undefined,
      hora_fin_plan: fin ? horaLocal(fin) : undefined,
      firmas: [],
      aviso_en: avisoExacto ? isoLocal(avisoExacto) : undefined,
      inicio_en: inicio ? isoLocal(inicio) : undefined,
      fin_en: fin ? isoLocal(fin) : undefined,
      falla: falla || clase || undefined,
      ubicacion: texto(c('Ubicación', 'ObjectSiteDesc')) || undefined,
      cerrada_origen: /terminad|realizad/.test(estadoTxt),
    });

    if (completada && inicio && fin) {
      const duracion = Math.max(1, Math.min(24 * 60, Math.round((fin.getTime() - inicio.getTime()) / 60000)));
      const dias = Math.max(0, Math.floor((hoy.getTime() - inicio.getTime()) / 86400000));
      informes.push({
        id_informe: `INF-${id}`,
        id_actividad: id,
        operadora: empresa,
        operador_asignado: 'IMPORTADO',
        id_pieza,
        nombre_pieza,
        fecha,
        hora_inicio: horaLocal(inicio),
        hora_fin: horaLocal(fin),
        duracion_min: duracion,
        observaciones: [detalle || breve, trabajo && trabajo !== '.' ? `Trabajo: ${trabajo}` : ''].filter(Boolean).join(' · '),
        foto_evidencia_url: '',
        costo_mantenimiento: costoMantenimiento(duracion, tipo, empresa),
        ahorro_estimado: estimarAhorro(tipo, empresa, 50), // vida útil desconocida: se asume 50 %
        riesgo_score: puntajeRiesgo(50, tipo === 'correctivo' ? 1 : 0, dias),
        tipo_observacion: tipo === 'correctivo' ? 'falla' : 'sin_novedad',
        tipo_trabajo: tipo,
        sistema: sistema || clase,
        zona,
      });
    }
  });

  guardarLote('actividades', actividades);
  guardarLote('informes', informes);

  const avisos: string[] = [];
  const resumen = ['CAF', 'ALSTOM', 'CFMQ'].map((e) => `${e} ${porEmpresa[e] ?? 0}`).join(' · ');
  avisos.push(`Fallas por empresa: ${resumen}.`);
  const rango = actividades.map((a) => a.fecha).sort();
  if (rango.length) avisos.push(`Periodo: ${rango[0]} a ${rango[rango.length - 1]}.`);
  if (conteo.fuera) avisos.push(`${conteo.fuera} filas de SIR/recaudo u otras empresas omitidas (MetroCore trabaja con CAF, ALSTOM y CFMQ).`);
  if (conteo.cruzadas) avisos.push(`${conteo.cruzadas} órdenes de la hoja OT ya venían en AVISOS DE FALLA y no se duplicaron.`);
  if (conteo.porSemana) avisos.push(`${conteo.porSemana} órdenes sin hora de aviso se fecharon con el lunes de su semana EOMMT.`);
  if (conteo.sinEmpresa) {
    const top = [...sistemasDesconocidos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([s, n]) => `${s} (${n})`).join(', ');
    avisos.push(`${conteo.sinEmpresa} filas sin empresa reconocible. Sistemas: ${top}. Agrega una columna "Empresa" para asignarlas.`);
  }
  if (conteo.duplicadas) avisos.push(`${conteo.duplicadas} filas con N° OT repetido se ignoraron.`);
  if (conteo.sinFecha) avisos.push(`${conteo.sinFecha} filas sin fecha válida se ignoraron.`);

  return {
    formato: `Excel oficial · ${hojas.map((h) => `hoja "${h.hoja}"`).join(' + ')}`,
    informes: informes.length,
    actividades: actividades.length,
    piezas: 0,
    omitidas: conteo.fuera + conteo.sinEmpresa + conteo.duplicadas + conteo.sinFecha,
    operadoras: [...new Set(actividades.map((a) => a.operadora))].sort(),
    avisos,
  };
}

// ---------- Plantillas del equipo ----------

function importarHistorial(filas: Fila[]): ResultadoImportacion {
  const avisos: string[] = [];
  const informes: Informe[] = [];
  filas.forEach((f, i) => {
    const c = lector(f);
    const req = ['id_informe', 'operadora', 'id_pieza', 'fecha'].filter((k) => !texto(c(k)));
    if (req.length) return void avisos.push(`Fila ${i + 2}: faltan ${req.join(', ')}`);
    if (!esOperadoraOficial(texto(c('operadora')))) return void avisos.push(`Fila ${i + 2}: operadora «${texto(c('operadora'))}» no es CAF, ALSTOM ni CFMQ`);
    const fecha = aFecha(c('fecha'));
    if (!fecha) return void avisos.push(`Fila ${i + 2}: fecha inválida`);
    const num = (k: string) => Number(texto(c(k)).replace(',', '.')) || 0;
    const zona = texto(c('zona')).toUpperCase();
    informes.push({
      id_informe: texto(c('id_informe')),
      id_actividad: texto(c('id_actividad')) || texto(c('id_informe')),
      operadora: texto(c('operadora')).toUpperCase(),
      operador_asignado: texto(c('operador_asignado')),
      id_pieza: normalizarIdPieza(texto(c('id_pieza'))),
      nombre_pieza: texto(c('nombre_pieza')) || texto(c('id_pieza')),
      fecha: fechaLocal(fecha),
      hora_inicio: texto(c('hora_inicio')),
      hora_fin: texto(c('hora_fin')),
      duracion_min: num('duracion_min') || duracionMin(texto(c('hora_inicio')), texto(c('hora_fin'))),
      observaciones: texto(c('observaciones')),
      foto_evidencia_url: texto(c('foto_evidencia_url')).startsWith('http') ? texto(c('foto_evidencia_url')) : '',
      costo_mantenimiento: num('costo_mantenimiento'),
      ahorro_estimado: num('ahorro_estimado'),
      riesgo_score: num('riesgo_score'),
      tipo_observacion: (texto(c('tipo_observacion')) || undefined) as Informe['tipo_observacion'],
      tipo_trabajo: texto(c('tipo_trabajo')) ? tipoDe(texto(c('tipo_trabajo'))) : undefined,
      sistema: texto(c('sistema')) || undefined,
      zona: zona in ZONAS ? (zona as Zona) : undefined,
    });
  });
  guardarLote('informes', informes);
  return {
    formato: 'historial_mantenimientos', informes: informes.length, actividades: 0, piezas: 0,
    omitidas: filas.length - informes.length, operadoras: [...new Set(informes.map((x) => x.operadora))].sort(), avisos,
  };
}

function importarPiezas(filas: Fila[]): ResultadoImportacion {
  const r = importarCatalogo(filas.map((f) => {
    const c = lector(f);
    const n = (k: string) => (texto(c(k)) === '' ? undefined : Number(texto(c(k)).replace(',', '.')));
    return {
      id_pieza: texto(c('id_pieza')) || undefined,
      operadora: texto(c('operadora')).toUpperCase() || undefined,
      nombre_visible: texto(c('nombre_visible')) || undefined,
      sistema: texto(c('sistema')) || undefined,
      ciclo_vida_km: n('ciclo_vida_km'),
      km_actuales: n('km_actuales'),
      unidad_vida: (texto(c('unidad_vida')) || undefined) as 'km' | 'ciclos' | 'horas' | undefined,
      zona: (texto(c('zona')).toUpperCase() || undefined) as Zona | undefined,
    };
  }));
  return {
    formato: 'catalogo_metro', informes: 0, actividades: 0, piezas: r.importadas, omitidas: r.avisos.length,
    operadoras: [...new Set(filas.map((f) => texto(lector(f)('operadora')).toUpperCase()).filter(Boolean))].sort(),
    avisos: r.avisos,
  };
}

// ---------- Punto de entrada ----------

export async function importarArchivo(archivo: File): Promise<ResultadoImportacion> {
  const nombre = archivo.name.toLowerCase();

  if (nombre.endsWith('.json')) {
    const datos: unknown = JSON.parse(await archivo.text());
    const filas = Array.isArray(datos) ? datos : (datos as { piezas?: unknown[] }).piezas;
    if (!Array.isArray(filas)) throw new Error('El JSON debe ser una lista de piezas o { "piezas": [...] }');
    return importarPiezas(filas as Fila[]);
  }

  const XLSX = await import('xlsx'); // se carga solo al importar: no pesa en el arranque de la PWA
  const libro = nombre.endsWith('.csv')
    ? XLSX.read(await archivo.text(), { type: 'string', raw: true })
    : XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true });
  const filasDe = (hoja: WorkSheet) => XLSX.utils.sheet_to_json<Fila>(hoja, { defval: '' });

  const oficiales = ['avisos de falla', 'ot']
    .map((n) => libro.SheetNames.find((h) => norm(h) === n))
    .filter((h): h is string => Boolean(h));
  if (oficiales.length) return importarOrdenes(oficiales.map((hoja) => ({ hoja, filas: filasDe(libro.Sheets[hoja]) })));

  const filas = filasDe(libro.Sheets[libro.SheetNames[0]]);
  if (!filas.length) throw new Error('El archivo no tiene filas');
  const columnas = new Set(Object.keys(filas[0]).map(norm));
  if (columnas.has('id_informe')) return importarHistorial(filas);
  if (columnas.has('id_pieza') && columnas.has('ciclo_vida_km')) return importarPiezas(filas);
  if (columnas.has('sistema') || columnas.has('clase elemento')) return importarOrdenes([{ hoja: libro.SheetNames[0], filas }]);
  throw new Error('Formato no reconocido. Usa el Excel oficial (hoja "AVISOS DE FALLA" u "OT"), historial_mantenimientos.csv o catalogo_metro.json.');
}

// ---------- Exportación Power BI ----------

export const COLUMNAS_HISTORIAL: (keyof Informe)[] = [
  'id_informe', 'id_actividad', 'operadora', 'operador_asignado', 'id_pieza', 'nombre_pieza', 'fecha',
  'hora_inicio', 'hora_fin', 'duracion_min', 'observaciones', 'foto_evidencia_url', 'costo_mantenimiento',
  'ahorro_estimado', 'riesgo_score', 'tipo_observacion', 'tipo_trabajo', 'sistema', 'zona',
];

const celdaCSV = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV con BOM UTF-8 (Excel y Power BI leen bien las tildes). Las fotos Base64 se marcan, no se incrustan. */
export function historialCSV(informes: Informe[]): string {
  const filas = [...informes]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .map((i) => COLUMNAS_HISTORIAL.map((k) => {
      if (k === 'foto_evidencia_url') return i.foto_evidencia_url.startsWith('data:') ? 'evidencia_en_app' : i.foto_evidencia_url;
      return celdaCSV(i[k]);
    }).join(','));
  return '﻿' + [COLUMNAS_HISTORIAL.join(','), ...filas].join('\r\n');
}

export function descargarTexto(nombre: string, contenido: string, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Dataset limpio para Power BI ----------

export const COLUMNAS_DATASET = [
  'id_informe', 'fecha', 'anio', 'trimestre', 'mes', 'semana_iso', 'empresa', 'empresa_nombre', 'estacion_codigo', 'estacion',
  'sistema', 'id_pieza', 'pieza', 'tipo_trabajo', 'prioridad', 'origen', 'tipo_observacion', 'hora_inicio', 'hora_fin',
  'duracion_h', 'meta_atencion_h', 'a_tiempo', 'costo_usd', 'ahorro_usd', 'riesgo', 'vida_util_pct', 'semaforo',
  'items_checklist', 'items_cumple', 'items_no_cumple', 'items_observacion', 'no_conformidad', 'registro_completo',
  'antecedentes', 'aprobado',
] as const;

const META_ATENCION_H: Record<Prioridad, number> = { alta: 4, media: 48, baja: 96 };

function semanaIso(fecha: string): number {
  const [a, m, d] = fecha.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - inicio.getTime()) / 86400000 + 1) / 7);
}

/**
 * Una fila por informe, ya unida con su actividad (prioridad, firmas) y su pieza (vida útil, semáforo),
 * con columnas de calendario y banderas 1/0: se carga en Power BI sin transformar nada.
 * Punto decimal, fechas ISO, UTF-8 con BOM, sin fotos ni audio.
 */
export function datasetPowerBI(informes: Informe[], actividades: Actividad[], piezas: { id_pieza: string; porcentaje_vida_util: number; estado_semaforo: string }[]): string {
  const actPorId = new Map(actividades.map((a) => [a.id_actividad, a]));
  const piezaPorId = new Map(piezas.map((p) => [p.id_pieza, p]));
  const n2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
  const filas = [...informes].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((i) => {
    const a = actPorId.get(i.id_actividad);
    const p = piezaPorId.get(i.id_pieza);
    const prioridad = a?.prioridad ?? (i.tipo_trabajo === 'correctivo' ? 'alta' : 'media');
    const horas = i.duracion_min / 60;
    const items = i.checklist ?? [];
    const mes = Number(i.fecha.slice(5, 7));
    const fila: Record<(typeof COLUMNAS_DATASET)[number], string | number> = {
      id_informe: i.id_informe, fecha: i.fecha, anio: Number(i.fecha.slice(0, 4)), trimestre: `T${Math.ceil(mes / 3)}`, mes,
      semana_iso: semanaIso(i.fecha), empresa: i.operadora, empresa_nombre: nombreOperadoraCSV(i.operadora),
      estacion_codigo: i.zona ?? '', estacion: i.zona ? ZONAS[i.zona] : '', sistema: i.sistema ?? '', id_pieza: i.id_pieza,
      pieza: i.nombre_pieza, tipo_trabajo: i.tipo_trabajo ?? '', prioridad, origen: a?.origen ?? 'plan',
      tipo_observacion: i.tipo_observacion ?? '', hora_inicio: i.hora_inicio, hora_fin: i.hora_fin, duracion_h: n2(horas),
      meta_atencion_h: META_ATENCION_H[prioridad], a_tiempo: i.tipo_trabajo === 'correctivo' ? Number(horas > 0 && horas <= META_ATENCION_H[prioridad]) : '',
      costo_usd: n2(i.costo_mantenimiento), ahorro_usd: n2(i.ahorro_estimado), riesgo: i.riesgo_score,
      vida_util_pct: p ? n2(p.porcentaje_vida_util) : '', semaforo: p?.estado_semaforo ?? '',
      items_checklist: items.length, items_cumple: items.filter((c) => c.resultado === 'ok').length,
      items_no_cumple: items.filter((c) => c.resultado === 'nok').length, items_observacion: items.filter((c) => c.resultado === 'observacion').length,
      no_conformidad: Number(i.tipo_observacion === 'no_conformidad' || items.some((c) => c.resultado === 'nok')),
      registro_completo: Number(!!(i.hora_inicio && i.hora_fin && i.duracion_min > 0 && i.observaciones.trim().length >= 10)),
      antecedentes: i.antecedentes?.length ?? 0,
      aprobado: Number(!!a?.firmas?.some((f) => f.etapa === 'aprobacion' && f.conforme)),
    };
    return COLUMNAS_DATASET.map((k) => celdaCSV(fila[k])).join(',');
  });
  return '﻿' + [COLUMNAS_DATASET.join(','), ...filas].join('\r\n');
}

const nombreOperadoraCSV = (op: string) =>
  ({ CAF: 'Material rodante', ALSTOM: 'Señalización ferroviaria', CFMQ: 'Infraestructura y sistemas' } as Record<string, string>)[op] ?? op;
