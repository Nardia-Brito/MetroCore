// Única puerta de acceso a datos para las vistas. Funciona igual con o sin Firebase:
// toda escritura va primero al espejo local y luego a Firestore sin bloquear la interfaz.
import { collection, disableNetwork, doc, enableNetwork, getDocsFromServer, limit, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { asegurarSesionFirebase, db, errorSesion, firebaseConfigurado } from './firebase';
import { generarSeed } from '../data/seedMetroData';
import {
  CAMPO_ID, COLECCIONES, ETAPAS_FLUJO, OPERADORAS_ADMITIDAS, ZONAS, esOperadoraOficial, etiquetaRol,
  type Actividad, type Coleccion, type DocumentoPlanificacion, type DocumentoPorColeccion, type Escenario, type EstadoActividad,
  type EstadoSenal, type FirmaFlujo, type Informe, type ItemChecklist, type Operadora, type Pieza, type Rol, type SolicitudPermiso,
  type TipoIncidencia, type TipoObservacion, type Usuario, type Zona,
} from '../types/metro';
import type { ResultadoPlanificacion } from '../utils/planificacion';
import { actualizarEstadoPieza, normalizarIdPieza } from '../utils/piezas';
import { duracionMin, fechaTurno } from '../utils/fechas';
import type { PresetEscenario } from '../utils/emergencia';
import { costoMantenimiento, estimarAhorro, puntajeRiesgo } from '../utils/mlEngine';
import { LIMITE_SEGURO, bytesDocumento, comprimirImagen } from '../utils/imagen';
import { antecedentesDe } from '../utils/antecedentes';
import { anonimizarRegistro } from '../utils/anonimizar';

export { comprimirImagen };

type Datos = { [C in Coleccion]: DocumentoPorColeccion[C][] };

export const PREFIJO = 'metrocore:v1:';
const memoria = new Map<string, string>();

/** Solo CAF, ALSTOM y CFMQ: cualquier dato de otra empresa (importaciones antiguas) se ignora. */
const deOperadoraOficial = (d: object) => {
  const op = (d as { operadora?: string | null }).operadora;
  return op === undefined || op === null || op === '' || esOperadoraOficial(op);
};

// ---------- Almacenamiento local ----------

function leerCrudo(clave: string): string | null {
  if (memoria.has(clave)) return memoria.get(clave)!;
  try {
    return globalThis.localStorage?.getItem(clave) ?? null;
  } catch {
    return null;
  }
}

function escribirCrudo(clave: string, valor: string) {
  try {
    globalThis.localStorage.setItem(clave, valor);
    memoria.delete(clave);
  } catch {
    memoria.set(clave, valor); // cuota llena o storage bloqueado: se conserva en memoria
  }
}

let seed: Datos | null = null;

function leer<C extends Coleccion>(col: C): DocumentoPorColeccion[C][] {
  const crudo = leerCrudo(PREFIJO + col);
  if (crudo) {
    try {
      return (JSON.parse(crudo) as DocumentoPorColeccion[C][]).filter(deOperadoraOficial);
    } catch {
      /* dato corrupto: se vuelve a la semilla */
    }
  }
  seed ??= generarSeed();
  return (seed[col] ?? []) as DocumentoPorColeccion[C][];
}

const oyentes = new Map<Coleccion, Set<() => void>>();
const notificar = (col: Coleccion) => oyentes.get(col)?.forEach((fn) => fn());

function guardarLocal<C extends Coleccion>(col: C, docs: DocumentoPorColeccion[C][]) {
  escribirCrudo(PREFIJO + col, JSON.stringify(docs));
  notificar(col);
}

const idDe = <C extends Coleccion>(col: C, d: DocumentoPorColeccion[C]) => String(d[CAMPO_ID[col]]);

/** Registros importados del Excel oficial del Metro (ids XLS-…). */
const esImportado = (d: object) => String((d as { id_actividad?: string }).id_actividad ?? '').startsWith('XLS-');
/**
 * Lo que se sube a Firestore: los registros del Excel van anonimizados (sin nombres, correos personales
 * ni códigos de personal); equipos, estaciones, fechas, tiempos y métricas quedan intactos.
 */
const paraNube = <T extends object>(d: T): T => (esImportado(d) ? anonimizarRegistro(d) : d);

function upsertLocal<C extends Coleccion>(col: C, nuevo: DocumentoPorColeccion[C]) {
  const docs = [...leer(col)];
  const i = docs.findIndex((d) => idDe(col, d) === idDe(col, nuevo));
  if (i >= 0) docs[i] = nuevo;
  else docs.unshift(nuevo);
  guardarLocal(col, docs);
}

// Sincroniza pestañas abiertas (útil para la demo: operador y supervisor a la vez).
globalThis.addEventListener?.('storage', (e: StorageEvent) => {
  const col = COLECCIONES.find((c) => e.key === PREFIJO + c);
  if (col) notificar(col);
});

// ---------- Estado de sincronización ----------

export type ModoDatos = 'local' | 'firebase';
let modo: ModoDatos = 'local';
let ultimoError = '';
const oyentesEstado = new Set<() => void>();

function fijarEstado(nuevo: ModoDatos, error = '') {
  modo = nuevo;
  ultimoError = error;
  oyentesEstado.forEach((fn) => fn());
}

export const estadoSync = () => ({ modo, ultimoError, sinRedSimulada, pendientes: cantidadPendientes() });

// ---------- Simulador de conectividad (demo bajo tierra) ----------
// Corta de verdad la red de Firestore en este dispositivo: lo que se guarde queda en la cola de
// pendientes y se sube al «recuperar señal», igual que cuando se vuelve del túnel.
const CLAVE_SIN_RED = 'metrocore:v1:simular-sin-red';
let sinRedSimulada = (() => {
  try { return localStorage.getItem(CLAVE_SIN_RED) === '1'; } catch { return false; }
})();
if (sinRedSimulada && db) void disableNetwork(db).catch(() => undefined);

export async function simularSinRed(activo: boolean) {
  sinRedSimulada = activo;
  try { localStorage.setItem(CLAVE_SIN_RED, activo ? '1' : '0'); } catch { /* sin almacenamiento */ }
  oyentesEstado.forEach((fn) => fn());
  // Quien entra al túnel queda «sin señal» con su último contacto para que Supervisor y Administrativo lo vean.
  const yo = sesionActual();
  if (!db) {
    if (yo) fijarSenal(yo.id_usuario, activo ? 'sin_senal' : 'conectado');
    return;
  }
  if (activo) {
    if (yo) {
      const u = leer('usuarios').find((x) => x.id_usuario === yo.id_usuario);
      if (u) {
        const marcado = { ...u, senal: 'sin_senal' as const, senal_actualizada: new Date().toISOString() };
        upsertLocal('usuarios', marcado);
        await Promise.race([setDoc(doc(db, 'usuarios', u.id_usuario), paraNube(marcado)).catch(() => undefined), new Promise((r) => setTimeout(r, 1500))]);
      }
    }
    await disableNetwork(db).catch(() => undefined);
  } else {
    await enableNetwork(db).catch(() => undefined);
    preparado = null;
    await prepararRemoto();
    if (yo) fijarSenal(yo.id_usuario, 'conectado');
    oyentesEstado.forEach((fn) => fn());
  }
}
export function suscribirEstado(fn: () => void) {
  oyentesEstado.add(fn);
  return () => void oyentesEstado.delete(fn);
}

let preparado: Promise<boolean> | null = null;

/** Abre sesión y, si Firestore está vacío, lo siembra antes de leer o escribir. */
function prepararRemoto(): Promise<boolean> {
  preparado ??= asegurarSesionFirebase().then(async (ok) => {
    if (!ok || !db) {
      preparado = null;
      if (firebaseConfigurado) fijarEstado('local', errorSesion || 'Sin sesión en Firebase');
      return false;
    }
    try {
      const muestra = await getDocsFromServer(query(collection(db, 'piezas'), limit(1)));
      if (muestra.empty) void escribirSemilla().catch((e) => fijarEstado('local', String(e.message ?? e)));
    } catch {
      preparado = null; // sin conexión: se vuelve a comprobar más tarde
    }
    void subirPendientes();
    return true;
  });
  return preparado;
}

// ---------- Cola de pendientes ----------
// Si se guarda algo antes de tener sesión en Firebase (sin Wi-Fi al abrir la app), el documento
// queda en el espejo local y su referencia aquí. Al reconectar se sube la versión local más reciente.
// Con sesión abierta, la propia caché offline de Firestore encola las escrituras.

const CLAVE_PENDIENTES = PREFIJO + 'pendientes';

function leerPendientes(): string[] {
  try {
    return JSON.parse(leerCrudo(CLAVE_PENDIENTES) ?? '[]') as string[];
  } catch {
    return [];
  }
}

function marcarPendiente(col: Coleccion, id: string) {
  const lista = new Set(leerPendientes());
  lista.add(`${col}/${id}`);
  escribirCrudo(CLAVE_PENDIENTES, JSON.stringify([...lista]));
  oyentesEstado.forEach((fn) => fn());
}

export const cantidadPendientes = () => leerPendientes().length;

let subiendo = false;
async function subirPendientes() {
  const base = db;
  const lista = leerPendientes();
  if (!base || subiendo || !lista.length || sinRedSimulada) return;
  subiendo = true;
  try {
    for (const ruta of lista) {
      const [col, id] = ruta.split('/') as [Coleccion, string];
      const d = leer(col).find((x) => idDe(col, x) === id);
      if (d) setDoc(doc(base, col, id), paraNube(d as object)).catch((e) => fijarEstado('local', String(e.message ?? e)));
    }
    escribirCrudo(CLAVE_PENDIENTES, '[]'); // ya están en la cola offline del SDK
  } finally {
    subiendo = false;
    oyentesEstado.forEach((fn) => fn());
  }
}

async function escribirRemoto<C extends Coleccion>(col: C, d: DocumentoPorColeccion[C]) {
  if (!firebaseConfigurado) return;
  if (sinRedSimulada || !db || !(await prepararRemoto())) return void marcarPendiente(col, idDe(col, d));
  // Sin await: sin conexión la promesa no resuelve hasta que el servidor confirma.
  setDoc(doc(db, col, idDe(col, d)), paraNube(d as object)).catch((e) => fijarEstado('local', String(e.message ?? e)));
}

// Al volver el Wi-Fi se reintenta la sesión y se suben los pendientes.
globalThis.addEventListener?.('online', () => { if (!sinRedSimulada) void prepararRemoto(); });

function guardar<C extends Coleccion>(col: C, d: DocumentoPorColeccion[C]) {
  upsertLocal(col, d);
  void escribirRemoto(col, d);
}

async function escribirLoteRemoto<C extends Coleccion>(col: C, docs: DocumentoPorColeccion[C][]) {
  const base = db;
  if (!firebaseConfigurado || !docs.length) return;
  if (sinRedSimulada || !base || !(await prepararRemoto())) return void docs.forEach((d) => marcarPendiente(col, idDe(col, d)));
  for (let i = 0; i < docs.length; i += 400) { // Firestore admite 500 operaciones por lote
    const lote = writeBatch(base);
    docs.slice(i, i + 400).forEach((d) => lote.set(doc(base, col, idDe(col, d)), paraNube(d as object)));
    lote.commit().catch((e) => fijarEstado('local', String(e.message ?? e)));
  }
}

/** Guarda muchos documentos de una vez (importación de Excel): una sola escritura local. */
export function guardarLote<C extends Coleccion>(col: C, nuevos: DocumentoPorColeccion[C][]) {
  if (!nuevos.length) return;
  const ids = new Set(nuevos.map((d) => idDe(col, d)));
  guardarLocal(col, [...nuevos, ...leer(col).filter((d) => !ids.has(idDe(col, d)))]);
  void escribirLoteRemoto(col, nuevos);
}

// ---------- Lectura en tiempo real ----------

export function suscribir<C extends Coleccion>(
  col: C,
  operadora: Operadora | null,
  callback: (docs: DocumentoPorColeccion[C][]) => void,
): () => void {
  const pertenece = (d: DocumentoPorColeccion[C]) =>
    !operadora || (d as { operadora?: Operadora | null }).operadora === operadora;
  const emitir = () => callback(leer(col).filter(pertenece));

  if (!oyentes.has(col)) oyentes.set(col, new Set());
  oyentes.get(col)!.add(emitir);
  emitir();

  let cancelado = false;
  let detenerRemoto: (() => void) | undefined;
  let reintento: ReturnType<typeof setTimeout> | undefined;

  const conectar = () => void prepararRemoto().then((ok) => {
    if (cancelado) return;
    if (!ok || !db) {
      // Sin red o sin sesión al abrir: se reintenta cada 15 s sin bloquear la interfaz.
      if (firebaseConfigurado) reintento = setTimeout(conectar, 15000);
      return;
    }
    const base = collection(db, col);
    detenerRemoto = onSnapshot(
      operadora ? query(base, where('operadora', '==', operadora)) : base,
      { includeMetadataChanges: true }, // avisa al pasar de servidor a caché (Wi-Fi caído) y viceversa
      (snap) => {
        fijarEstado(snap.metadata.fromCache ? 'local' : 'firebase');
        if (!snap.docChanges().length) return; // solo cambió el estado de conexión
        if (snap.empty) return; // Firestore sin sembrar o caché vacía: se mantiene lo local
        const remotos = snap.docs.map((d) => d.data() as DocumentoPorColeccion[C]).filter(deOperadoraOficial);
        const ids = new Set(remotos.map((d) => idDe(col, d)));
        const resto = leer(col).filter((d) =>
          snap.metadata.fromCache || esImportado(d) ? !ids.has(idDe(col, d)) : !pertenece(d),
        );
        guardarLocal(col, [...remotos, ...resto]);
      },
      (error) => fijarEstado('local', error.code === 'permission-denied'
        ? 'Permiso denegado: publica firestore.rules y activa Auth anónima'
        : error.message),
    );
  });
  conectar();

  return () => {
    cancelado = true;
    clearTimeout(reintento);
    detenerRemoto?.();
    oyentes.get(col)?.delete(emitir);
  };
}

export const obtener = <C extends Coleccion>(col: C, operadora: Operadora | null = null) =>
  leer(col).filter((d) => !operadora || (d as { operadora?: Operadora | null }).operadora === operadora);

/**
 * Operadoras del selector, leídas de forma dinámica: CAF, ALSTOM y CFMQ (siempre en ese orden), las de
 * VITE_OPERADORAS_EXTRA y cualquier otra admitida que aparezca en piezas, actividades o usuarios.
 */
export function listarOperadoras(): Operadora[] {
  const enDatos = new Set<string>();
  for (const col of ['piezas', 'usuarios', 'actividades'] as const) {
    for (const d of leer(col)) {
      const op = (d as { operadora?: string | null }).operadora;
      if (op) enDatos.add(op.toUpperCase().trim());
    }
  }
  const base = OPERADORAS_ADMITIDAS;
  return [...base, ...[...enDatos].filter((op) => !base.includes(op) && esOperadoraOficial(op)).sort()];
}

// ---------- Sesión demo ----------

const CLAVE_SESION = PREFIJO + 'sesion';

/** Login de DEMOSTRACIÓN (se valida en el cliente). Para producción usar Firebase Auth con claims. */
export function iniciarSesion(usuario: string, clave: string): Usuario | null {
  const u = leer('usuarios').find((x) => x.usuario === usuario.trim().toLowerCase() && x.clave_demo === clave);
  if (u) escribirCrudo(CLAVE_SESION, u.id_usuario);
  return u ?? null;
}

export function sesionActual(): Usuario | null {
  const id = leerCrudo(CLAVE_SESION);
  return leer('usuarios').find((u) => u.id_usuario === id) ?? null;
}

export const cerrarSesion = () => escribirCrudo(CLAVE_SESION, '');

/**
 * Acceso rápido de la demo: entra con el usuario del rol y la operadora elegidos (CAF, ALSTOM o CFMQ).
 * Si esa operadora aún no tiene usuario de ese rol, se crea uno demo.
 */
export function accesoRapido(rol: Rol, operadora: Operadora | null): Usuario {
  const op = rol === 'Administrativo' ? null : operadora;
  if (op !== null && !esOperadoraOficial(op)) throw new Error(`Operadora no válida: usa ${OPERADORAS_ADMITIDAS.join(', ')}`);
  const usuarios = leer('usuarios');
  let u = usuarios.find((x) => x.rol === rol && (x.operadora ?? null) === op);
  if (!u) {
    const plantilla = usuarios.find((x) => x.rol === rol);
    const sufijo = (op ?? 'general').toLowerCase().replace(/[^a-z0-9]+/g, '');
    u = {
      id_usuario: `USR-${rol.slice(0, 2).toUpperCase()}-${sufijo.toUpperCase()}`,
      usuario: `${rol.toLowerCase()}.${sufijo}`,
      clave_demo: plantilla?.clave_demo,
      nombre: `${etiquetaRol(rol)} ${op ?? ''}`.trim(),
      rol,
      operadora: op,
      turno_horario: plantilla?.turno_horario ?? '22:00-06:00',
      break_horario: plantilla?.break_horario ?? '02:00-02:30',
    };
    guardar('usuarios', u);
  }
  escribirCrudo(CLAVE_SESION, u.id_usuario);
  return u;
}

// ---------- Escrituras de negocio ----------

const nuevoId = (prefijo: string) =>
  `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`.toUpperCase();

export function crearActividad(datos: Omit<Actividad, 'id_actividad' | 'estado'>): Actividad {
  const actividad: Actividad = { ...datos, id_actividad: nuevoId('ACT'), estado: 'pendiente', firmas: datos.firmas ?? [] };
  guardar('actividades', actividad);
  return actividad;
}

function buscarActividad(id_actividad: string): Actividad {
  const a = leer('actividades').find((x) => x.id_actividad === id_actividad);
  if (!a) throw new Error(`No existe la actividad ${id_actividad}`);
  return a;
}

export function cambiarEstadoActividad(id_actividad: string, estado: EstadoActividad) {
  guardar('actividades', { ...buscarActividad(id_actividad), estado });
}

/** Entrega → recepción → verificación → aprobación, en ese orden. */
export function registrarFirma(id_actividad: string, firma: Omit<FirmaFlujo, 'fecha_hora'>) {
  const actividad = buscarActividad(id_actividad);
  const firmas = actividad.firmas ?? [];
  if (actividad.estado !== 'completada') throw new Error('El trabajo aún no fue cerrado por el Operador o mantenedor');
  const hechas = firmas.filter((f) => f.conforme).map((f) => f.etapa);
  const siguiente = ETAPAS_FLUJO.find((e) => !hechas.includes(e));
  if (firma.etapa !== siguiente) {
    throw new Error(siguiente ? `La etapa pendiente es "${siguiente}"` : 'El trabajo ya está aprobado');
  }
  guardar('actividades', { ...actividad, firmas: [...firmas, { ...firma, fecha_hora: new Date().toISOString() }] });
}

/** Siguiente etapa del flujo Entrega → Recepción → Verificación → Aprobación (null = aprobado). */
export function etapaPendiente(a: Actividad) {
  const hechas = (a.firmas ?? []).filter((f) => f.conforme).map((f) => f.etapa);
  return ETAPAS_FLUJO.find((e) => !hechas.includes(e)) ?? null;
}

/** Edición rápida desde la bandeja del supervisor (corrige filas de PDF escaneados o irregulares). */
export function actualizarActividad(id_actividad: string, cambios: Partial<Omit<Actividad, 'id_actividad'>>): Actividad {
  const nueva = { ...buscarActividad(id_actividad), ...cambios };
  guardar('actividades', nueva);
  return nueva;
}

/** Deposita en la bandeja del supervisor las actividades traducidas de un documento de planificación. */
export function guardarPlanificacion(actividades: Actividad[]) {
  guardarLote('actividades', actividades.filter((a) => esOperadoraOficial(a.operadora)));
}

// ---------- Planificaciones maestras (solo Administrativo) ----------

/** Original en Base64 solo si cabe con holgura en un documento de Firestore (1 MiB). */
export const LIMITE_ORIGINAL_BYTES = 600 * 1024;

/**
 * El Administrativo publica el documento maestro: se guarda una ficha por empresa (visible para todos los
 * Administrativos en cualquier dispositivo) y sus filas «masticadas» quedan como tareas por asignar
 * en la bandeja del Supervisor de esa empresa.
 */
export function publicarPlanificacion(
  vista: ResultadoPlanificacion, admin: Usuario, archivoBase64?: string,
): DocumentoPlanificacion[] {
  if (admin.rol !== 'Administrativo') throw new Error('Solo el Administrativo puede subir planificaciones maestras');
  const actividades = vista.actividades.filter((a) => esOperadoraOficial(a.operadora));
  guardarPlanificacion(actividades);
  const ahora = new Date().toISOString();
  const base64 = archivoBase64 && archivoBase64.length * 0.75 <= LIMITE_ORIGINAL_BYTES ? archivoBase64 : undefined;
  const docs = listarOperadoras().filter((op) => actividades.some((a) => a.operadora === op)).map((op): DocumentoPlanificacion => {
    const propias = actividades.filter((a) => a.operadora === op);
    return {
      id_documento: nuevoId(`PLN-${op}`),
      operadora: op,
      nombre_archivo: vista.documento,
      formato: vista.formato,
      subido_por: admin.nombre,
      subido_en: ahora,
      total_actividades: propias.length,
      avisos: [...vista.avisos, ...(vista.omitidas.length ? [`${vista.omitidas.length} filas omitidas (SIR/recaudo, duplicadas o sin empresa)`] : [])],
      filas: propias.map((a) => ({
        id_actividad: a.id_actividad, fecha: a.fecha, descripcion: a.descripcion,
        ...(a.hora_inicio_plan ? { hora_inicio: a.hora_inicio_plan } : {}),
        ...(a.hora_fin_plan ? { hora_fin: a.hora_fin_plan } : {}),
        ...(a.zona ? { zona: a.zona } : {}),
        ...(a.prioridad ? { prioridad: a.prioridad } : {}),
      })),
      ...(base64 ? { archivo_base64: base64 } : {}),
    };
  });
  docs.forEach((d) => guardar('planificaciones', d));
  return docs;
}

export function archivarPlanificacion(id_documento: string, archivado = true) {
  const d = leer('planificaciones').find((x) => x.id_documento === id_documento);
  if (d) guardar('planificaciones', { ...d, archivado });
}

/** El Supervisor pide ver una parte (palabra clave, semana, estación…) de la planificación maestra de su empresa. */
export function solicitarPermiso(supervisor: Usuario, id_documento: string, parte: string, motivo: string): SolicitudPermiso {
  if (supervisor.rol !== 'Supervisor') throw new Error('Solo el Supervisor puede solicitar acceso a una planificación');
  const doc = leer('planificaciones').find((d) => d.id_documento === id_documento);
  if (!doc) throw new Error('No existe esa planificación');
  if (doc.operadora !== supervisor.operadora) throw new Error('Solo puedes pedir planificaciones de tu empresa');
  if (motivo.trim().length < 5) throw new Error('Explica brevemente para qué necesitas revisarla');
  const solicitud: SolicitudPermiso = {
    id_solicitud: nuevoId('SOL'), id_documento, nombre_documento: doc.nombre_archivo, operadora: doc.operadora,
    solicitante: supervisor.id_usuario, nombre_solicitante: supervisor.nombre, parte: parte.trim(), motivo: motivo.trim(),
    estado: 'pendiente', creada_en: new Date().toISOString(),
  };
  guardar('solicitudes', solicitud);
  return solicitud;
}

export function resolverSolicitud(id_solicitud: string, aprobar: boolean, admin: Usuario) {
  if (admin.rol !== 'Administrativo') throw new Error('Solo el Administrativo aprueba o rechaza solicitudes');
  const s = leer('solicitudes').find((x) => x.id_solicitud === id_solicitud);
  if (!s) throw new Error('No existe la solicitud');
  guardar('solicitudes', { ...s, estado: aprobar ? 'aprobada' : 'rechazada', resuelta_por: admin.nombre, resuelta_en: new Date().toISOString() });
}

/** Filas liberadas por una solicitud aprobada: las que contienen la «parte» pedida (vacía = todo el documento). */
export function filasLiberadas(doc: DocumentoPlanificacion, parte: string) {
  const clave = parte.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!clave) return doc.filas;
  return doc.filas.filter((f) => `${f.fecha} ${f.descripcion} ${f.zona ? ZONAS[f.zona] : ''} ${f.zona ?? ''}`
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(clave));
}

// ---------- Incidencias reportadas desde campo (bandeja del Administrativo, misma cascada) ----------

export interface NuevaIncidencia {
  tipo: TipoIncidencia;
  zona: Zona;
  descripcion: string;
  foto?: string; // data URL ya comprimido
}

/**
 * El Operador o mantenedor o el Supervisor reporta lluvia, inundación, falla u otro. Se guarda como solicitud
 * (clase «incidencia») y llega PRIMERO a la bandeja del Administrativo. Sin señal queda en la cola del
 * dispositivo y se sube sola al recuperar cobertura.
 */
export function reportarIncidencia(u: Usuario, d: NuevaIncidencia): SolicitudPermiso {
  if (u.rol === 'Administrativo') throw new Error('El Administrativo registra alertas desde «Mapa de la línea»');
  if (d.descripcion.trim().length < 5) throw new Error('Describe brevemente qué pasa (puedes dictarlo)');
  const etiqueta = { lluvia: 'Lluvia', inundacion: 'Inundación', falla: 'Falla', otro: 'Otro' }[d.tipo];
  const s: SolicitudPermiso = {
    id_solicitud: nuevoId('INC'), clase: 'incidencia', tipo_incidencia: d.tipo, zona: d.zona, rol_solicitante: u.rol,
    id_documento: '', nombre_documento: `${etiqueta} en ${ZONAS[d.zona]}`, operadora: u.operadora ?? '',
    solicitante: u.id_usuario, nombre_solicitante: u.nombre, parte: ZONAS[d.zona], motivo: d.descripcion.trim(),
    estado: 'pendiente', creada_en: new Date().toISOString(),
    ...(d.foto ? { foto_base64: d.foto } : {}),
  };
  guardar('solicitudes', s);
  return s;
}

/**
 * El Administrativo confirma (OK) o rechaza una incidencia. Al confirmar baja en cascada: se crea una tarea
 * prioritaria sin asignar para el Supervisor de la empresa que la reportó (y de CFMQ si es lluvia o inundación,
 * por la infraestructura); el Supervisor la asigna con 1 clic y al Operador o mantenedor le llega como prioritaria.
 */
export function resolverIncidencia(id_solicitud: string, confirmar: boolean, admin: Usuario): Actividad[] {
  if (admin.rol !== 'Administrativo') throw new Error('Solo el Administrativo confirma incidencias');
  const s = leer('solicitudes').find((x) => x.id_solicitud === id_solicitud && x.clase === 'incidencia');
  if (!s) throw new Error('No existe la incidencia');
  if (s.estado !== 'pendiente') throw new Error('La incidencia ya fue atendida');
  let tareas: Actividad[] = [];
  if (confirmar && s.zona) {
    const ops = new Set<string>([s.operadora].filter(Boolean));
    if (s.tipo_incidencia === 'lluvia' || s.tipo_incidencia === 'inundacion') ops.add('CFMQ');
    if (!ops.size) listarOperadoras().forEach((o) => ops.add(o));
    tareas = [...ops].filter(esOperadoraOficial).map((operadora) => despacharTarea({
      operadora, zona: s.zona!, origen: 'administracion', operador: null,
      descripcion: `Incidencia confirmada · ${s.nombre_documento}: ${s.motivo}`,
    }));
  }
  guardar('solicitudes', {
    ...s, estado: confirmar ? 'aprobada' : 'rechazada', resuelta_por: admin.nombre, resuelta_en: new Date().toISOString(),
    ...(tareas.length ? { id_actividad_generada: tareas.map((t) => t.id_actividad) } : {}),
  });
  return tareas;
}

/** Cobertura del dispositivo del Operador o mantenedor o del Supervisor (real o simulada para la demo). */
export function fijarSenal(id_usuario: string, senal: EstadoSenal) {
  const u = leer('usuarios').find((x) => x.id_usuario === id_usuario);
  if (u) guardar('usuarios', { ...u, senal, senal_actualizada: new Date().toISOString() });
}

export function guardarPieza(pieza: Pieza) {
  guardar('piezas', actualizarEstadoPieza(pieza));
}

/** Importa catalogo_metro.json de Mecánica. Devuelve los avisos de filas rechazadas. */
export function importarCatalogo(filas: Partial<Pieza>[]): { importadas: number; avisos: string[] } {
  const avisos: string[] = [];
  const vistos = new Set<string>();
  let importadas = 0;
  filas.forEach((f, i) => {
    const id = normalizarIdPieza(String(f.id_pieza ?? ''));
    const falta = (['id_pieza', 'operadora', 'nombre_visible', 'sistema', 'ciclo_vida_km', 'km_actuales'] as const)
      .filter((k) => f[k] === undefined || f[k] === '');
    if (falta.length) return void avisos.push(`Fila ${i + 1}: faltan ${falta.join(', ')}`);
    const operadora = String(f.operadora).trim().toUpperCase();
    if (!esOperadoraOficial(operadora)) return void avisos.push(`Fila ${i + 1}: operadora "${f.operadora}" no es CAF, ALSTOM ni CFMQ`);
    if (!(Number(f.ciclo_vida_km) > 0) || !(Number(f.km_actuales) >= 0)) return void avisos.push(`Fila ${i + 1}: valores numéricos inválidos`);
    if (vistos.has(id)) return void avisos.push(`Fila ${i + 1}: id_pieza duplicado "${id}"`);
    vistos.add(id);
    guardarPieza({
      ...(f as Pieza), id_pieza: id, operadora,
      ciclo_vida_km: Number(f.ciclo_vida_km), km_actuales: Number(f.km_actuales),
    });
    importadas++;
  });
  return { importadas, avisos };
}

// ---------- Cierre de actividad ----------
// Evidencias: la foto se guarda como JPEG Base64 (≤ 800 px) dentro del informe, sin Cloud Storage.

export interface CierreActividad {
  id_actividad: string;
  hora_inicio: string;
  hora_fin: string;
  observaciones: string;
  tipo_observacion: TipoObservacion;
  checklist?: ItemChecklist[];
  foto?: Blob | string | null; // archivo original o data URL ya comprimido
  vida_util_restablecida?: boolean; // true si se reemplazó la pieza
  audio_nota?: string; // nota de voz (data URL) cuando no hay dictado en el navegador
  responsable?: string; // nombre de quien entrega (firma de "Entrega")
}

/** Nota de voz: se admite hasta ~400 KB para no exceder el documento de Firestore junto con la foto. */
export const LIMITE_AUDIO_BYTES = 400 * 1024;

export async function cerrarActividad(cierre: CierreActividad): Promise<Informe> {
  const actividad = buscarActividad(cierre.id_actividad);
  if (actividad.estado === 'completada') throw new Error('La actividad ya fue cerrada');
  const duracion = duracionMin(cierre.hora_inicio, cierre.hora_fin);
  if (duracion <= 0 || duracion > 12 * 60) throw new Error('Revisa las horas: la duración debe ser entre 1 min y 12 h');
  const checklist = cierre.checklist ?? actividad.checklist ?? [];
  const sinResponder = checklist.filter((i) => i.obligatorio && i.resultado === 'pendiente').length;
  if (sinResponder) throw new Error(`Faltan ${sinResponder} ítems obligatorios de la lista de chequeo`);

  const pieza = leer('piezas').find((p) => p.id_pieza === actividad.id_pieza);
  const tipo = actividad.tipo_trabajo ?? 'preventivo';
  const fallasPrevias = leer('informes').filter(
    (i) => i.id_pieza === actividad.id_pieza && i.tipo_trabajo === 'correctivo',
  ).length;
  const vida = cierre.vida_util_restablecida ? 100 : (pieza?.porcentaje_vida_util ?? 100);

  const id_informe = nuevoId('INF');
  const foto = typeof cierre.foto === 'string' ? cierre.foto : cierre.foto ? await comprimirImagen(cierre.foto) : '';
  if (cierre.audio_nota && cierre.audio_nota.length * 0.75 > LIMITE_AUDIO_BYTES) {
    throw new Error('La nota de voz supera 400 KB. Graba un audio más corto o dicta el texto.');
  }
  // Cadena obligatoria: los últimos 4 informes relacionados viajan con este informe.
  const antecedentes = antecedentesDe({ ...actividad, sistema: pieza?.sistema }, leer('informes'));

  let informe: Informe = {
    id_informe,
    id_actividad: actividad.id_actividad,
    operadora: actividad.operadora,
    operador_asignado: actividad.operador_asignado,
    id_pieza: actividad.id_pieza,
    nombre_pieza: actividad.nombre_pieza,
    fecha: actividad.fecha,
    hora_inicio: cierre.hora_inicio,
    hora_fin: cierre.hora_fin,
    duracion_min: duracion,
    observaciones: cierre.observaciones.trim(),
    foto_evidencia_url: foto,
    costo_mantenimiento: costoMantenimiento(duracion, tipo, actividad.operadora),
    ahorro_estimado: estimarAhorro(tipo, actividad.operadora, pieza?.porcentaje_vida_util ?? 100),
    riesgo_score: puntajeRiesgo(vida, fallasPrevias + (tipo === 'correctivo' ? 1 : 0), 0),
    tipo_observacion: cierre.tipo_observacion,
    tipo_trabajo: tipo,
    sistema: pieza?.sistema,
    zona: actividad.zona,
    checklist,
    cerrado_en: new Date().toISOString(),
    antecedentes,
    ...(cierre.audio_nota ? { audio_nota: cierre.audio_nota } : {}),
  };

  // Límite de 1 MiB por documento de Firestore: si la foto lo excede, se reduce más; nunca se descarta en silencio.
  if (bytesDocumento(informe) > LIMITE_SEGURO && foto) {
    const reducida = await fetch(foto).then((r) => r.blob()).then((b) => comprimirImagen(b, 640, 0.5)).catch(() => null);
    if (reducida) informe = { ...informe, foto_evidencia_url: reducida };
  }
  if (bytesDocumento(informe) > LIMITE_SEGURO) {
    throw new Error(`El informe ocupa ${Math.round(bytesDocumento(informe) / 1024)} KB y supera el límite de 1 MB de Firestore. Usa una foto más pequeña.`);
  }

  guardar('informes', informe);
  // Cerrar = "Entrega" del Operador o mantenedor; el Supervisor continúa con Recepción → Verificación → Aprobación.
  const entrega: FirmaFlujo = {
    etapa: 'entrega',
    responsable: cierre.responsable ?? leer('usuarios').find((u) => u.id_usuario === actividad.operador_asignado)?.nombre ?? actividad.operador_asignado,
    rol_responsable: 'mantenedor',
    fecha_hora: new Date().toISOString(),
    conforme: true,
    comentario: `Informe ${id_informe}`,
  };
  const firmas = (actividad.firmas ?? []).filter((f) => f.etapa !== 'entrega');
  guardar('actividades', { ...actividad, estado: 'completada', checklist, firmas: [entrega, ...firmas] });
  if (pieza && cierre.vida_util_restablecida) guardarPieza({ ...pieza, km_actuales: 0 });
  return informe;
}

// ---------- Emergencias (compartidas entre roles) ----------

const ID_ESCENARIO = 'actual';

export const escenarioActivo = (): Escenario | null =>
  leer('escenarios').find((e) => e.id_escenario === ID_ESCENARIO && e.activo) ?? null;

/** Activa la simulación: la ven Administrativo, Supervisor y Operador (local y Firestore). */
export function activarEscenario(preset: PresetEscenario, usuario: Usuario): Escenario {
  const escenario: Escenario = {
    ...preset, id_escenario: ID_ESCENARIO, activo: true, iniciado: new Date().toISOString(), iniciado_por: usuario.nombre,
  };
  guardar('escenarios', escenario);
  return escenario;
}

export function finalizarEscenario() {
  const e = leer('escenarios').find((x) => x.id_escenario === ID_ESCENARIO);
  if (e) guardar('escenarios', { ...e, activo: false, pendiente_validacion: false });
}

// ---------- Cascada de alertas críticas ----------
// Sensor / reporte ciudadano / supervisor → Administrativo (valida) → Supervisor y Operador o mantenedor.

export const alertaPendiente = (): Escenario | null =>
  leer('escenarios').find((e) => e.id_escenario === ID_ESCENARIO && !e.activo && e.pendiente_validacion) ?? null;

/** Registra una alerta entrante. Nadie fuera del Administrativo la ve hasta que se valide. */
export function reportarAlerta(preset: PresetEscenario, reportadoPor: string, origen: NonNullable<Escenario['origen_alerta']>): Escenario {
  if (escenarioActivo()) throw new Error('Ya hay una emergencia difundida; finalízala antes de reportar otra.');
  const escenario: Escenario = {
    ...preset, id_escenario: ID_ESCENARIO, activo: false, pendiente_validacion: true, origen_alerta: origen,
    iniciado: new Date().toISOString(), iniciado_por: reportadoPor, comunicados_radio: [],
  };
  guardar('escenarios', escenario);
  return escenario;
}

export function descartarAlerta() {
  const e = alertaPendiente();
  if (e) guardar('escenarios', { ...e, pendiente_validacion: false });
}

/**
 * El Administrativo da el OK: la alerta se difunde como prioridad máxima a todos los dispositivos con red
 * y se crea una tarea de emergencia por operadora, asignada a la cuadrilla con base más cercana.
 */
export function validarAlerta(admin: Usuario): { escenario: Escenario; tareas: Actividad[] } {
  if (admin.rol !== 'Administrativo') throw new Error('Solo el Administrativo puede validar alertas críticas');
  const pendiente = alertaPendiente();
  if (!pendiente) throw new Error('No hay alertas por validar');
  const escenario: Escenario = {
    ...pendiente, activo: true, pendiente_validacion: false, validado_por: admin.nombre, validado_en: new Date().toISOString(),
  };
  guardar('escenarios', escenario);

  const usuarios = leer('usuarios');
  const orden = (z?: Zona) => (z === escenario.zona_critica ? 0 : z && escenario.zonas_afectadas.includes(z) ? 1 : 2);
  const tareas = listarOperadoras().flatMap((operadora) => {
    const cuadrilla = usuarios.filter((u) => u.rol === 'Operador' && u.operadora === operadora)
      .sort((a, b) => orden(a.zona_base) - orden(b.zona_base));
    if (!cuadrilla.length) return [];
    const pieza = leer('piezas').filter((p) => p.operadora === operadora && p.zona === escenario.zona_critica)
      .sort((a, b) => a.porcentaje_vida_util - b.porcentaje_vida_util)[0];
    return [despacharTarea({
      operadora, zona: escenario.zona_critica, origen: 'emergencia', operador: cuadrilla[0], id_pieza: pieza?.id_pieza,
      descripcion: `ALERTA VALIDADA · ${escenario.titulo}: asegurar equipos de ${operadora} en ${ZONAS[escenario.zona_critica]}`,
    })];
  });
  return { escenario, tareas };
}

/** El supervisor confirma que avisó por radio a un Operador o mantenedor sin señal. */
/**
 * Deja registrado que a una persona sin señal se le comunicó la alerta por radio. Con una emergencia activa
 * se guarda en el escenario; si la alerta es una prioridad confirmada por Administración (incidencia o envío
 * desde el mapa), se guarda en esa actividad.
 */
export function registrarComunicadoRadio(id_usuario: string, id_actividad?: string) {
  const e = escenarioActivo();
  if (e) {
    const lista = new Set(e.comunicados_radio ?? []);
    lista.add(id_usuario);
    guardar('escenarios', { ...e, comunicados_radio: [...lista] });
    return;
  }
  if (!id_actividad) return;
  const a = buscarActividad(id_actividad);
  guardar('actividades', { ...a, comunicados_radio: [...new Set([...(a.comunicados_radio ?? []), id_usuario])] });
}

export interface Despacho {
  operadora: Operadora;
  zona: Zona;
  descripcion: string;
  origen: 'emergencia' | 'administracion';
  operador?: Usuario | null; // sin operador: queda para que el supervisor la asigne
  id_pieza?: string;
}

/** Crea una tarea prioritaria (alta) para hoy en la estación indicada. */
export function despacharTarea(d: Despacho): Actividad {
  const pieza = d.id_pieza ? leer('piezas').find((p) => p.id_pieza === d.id_pieza) : undefined;
  const ahora = new Date();
  const hh = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const inicio = ahora.getHours() * 60 + ahora.getMinutes();
  const escenario = escenarioActivo();
  return crearActividad({
    operadora: d.operadora,
    operador_asignado: d.operador?.id_usuario ?? '',
    turno_horario: d.operador?.turno_horario ?? '22:00-06:00',
    break_horario: d.operador?.break_horario ?? '02:00-02:30',
    id_pieza: pieza?.id_pieza ?? `estacion_${d.zona.toLowerCase()}`,
    nombre_pieza: pieza?.nombre_visible ?? `Estación ${ZONAS[d.zona]}`,
    descripcion: d.descripcion,
    fecha: fechaTurno(ahora),
    tipo_trabajo: 'correctivo',
    prioridad: 'alta',
    zona: d.zona,
    hora_inicio_plan: hh(inicio),
    hora_fin_plan: hh(inicio + 90),
    origen: d.origen,
    ...(escenario ? { id_escenario: `${escenario.preset}@${escenario.iniciado}` } : {}),
    firmas: [],
  });
}

/** Reasigna una tarea a otro operador (redistribución de personal). */
export function asignarOperador(id_actividad: string, operador: Usuario) {
  const a = buscarActividad(id_actividad);
  guardar('actividades', {
    ...a, operador_asignado: operador.id_usuario, turno_horario: operador.turno_horario, break_horario: operador.break_horario,
  });
}

// ---------- Administración de la demo ----------

/** El lote queda en la caché local al instante; la promesa resuelve cuando el servidor confirma. */
async function escribirSemilla(): Promise<number> {
  if (!db) return 0;
  const datos = generarSeed();
  const lote = writeBatch(db); // la semilla tiene menos de 500 documentos
  let total = 0;
  for (const col of COLECCIONES) {
    for (const d of datos[col]) {
      lote.set(doc(db, col, idDe(col, d)), d as object);
      total++;
    }
  }
  await lote.commit();
  return total;
}

/** Vuelve a cargar la demo en Firestore (actualiza las actividades al turno de hoy). */
export async function sembrarFirestore(): Promise<number> {
  if (!(await asegurarSesionFirebase())) throw new Error('Firebase no está configurado o no hay sesión');
  return escribirSemilla();
}

export function reiniciarDemo() {
  seed = generarSeed();
  COLECCIONES.forEach((col) => guardarLocal(col, seed![col] as never));
}

/**
 * Dispositivos con datos de una versión anterior: agrega las cuadrillas nuevas de la semilla
 * y la estación base de cada operador, sin tocar nada más.
 */
function incorporarCuadrillasNuevas() {
  if (!leerCrudo(PREFIJO + 'usuarios')) return; // sin datos guardados: ya se usa la semilla actual
  const locales = leer('usuarios');
  const porId = new Map(locales.map((u) => [u.id_usuario, u]));
  for (const s of generarSeed().usuarios) {
    const actual = porId.get(s.id_usuario);
    if (!actual) guardar('usuarios', s);
    else if (!actual.zona_base && s.zona_base) guardar('usuarios', { ...actual, zona_base: s.zona_base });
  }
}
incorporarCuadrillasNuevas();
