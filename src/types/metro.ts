// Contrato de datos de MetroCore. Los nombres de colecciones y campos base NO se cambian:
// los usan el visor 3D, Firebase y Power BI. Los campos con "?" son extensiones para
// cubrir los criterios de aceptación del Track 3.

/** Operadoras oficiales del Metro de Quito en MetroCore (SIR/recaudo queda fuera del alcance). */
export const OPERADORAS = ['CAF', 'ALSTOM', 'CFMQ'] as const;
/**
 * Operadoras adicionales sin tocar código: VITE_OPERADORAS_EXTRA=SIEMENS en .env (el PDF oficial asigna el sistema
 * eléctrico a Siemens; se activa si los organizadores lo confirman). El selector las lee junto con las de los datos.
 */
export const OPERADORAS_EXTRA: string[] = String(import.meta.env?.VITE_OPERADORAS_EXTRA ?? '')
  .split(',').map((x) => x.toUpperCase().trim()).filter((x) => x && !(OPERADORAS as readonly string[]).includes(x));
export const OPERADORAS_ADMITIDAS: string[] = [...OPERADORAS, ...OPERADORAS_EXTRA];
/** Código de empresa en MAYÚSCULAS: CAF, ALSTOM, CFMQ (o una de VITE_OPERADORAS_EXTRA). */
export type Operadora = string;
export const esOperadoraOficial = (op: unknown): op is Operadora =>
  typeof op === 'string' && OPERADORAS_ADMITIDAS.includes(op.toUpperCase().trim());

export const NOMBRE_OPERADORA: Record<string, string> = {
  CAF: 'Material rodante (trenes)',
  ALSTOM: 'Señalización ferroviaria',
  CFMQ: 'Infraestructura, electricidad y telecomunicaciones',
  SIEMENS: 'Sistema eléctrico',
};

export const nombreOperadora = (op: string) => NOMBRE_OPERADORA[op] ?? op;

export const ZONAS = {
  QU: 'Quitumbe', MV: 'Morán Valverde', SO: 'Solanda', CA: 'Cardenal de la Torre', RE: 'El Recreo',
  MA: 'La Magdalena', SF: 'San Francisco', AL: 'La Alameda', EJ: 'El Ejido', UC: 'Universidad Central',
  PR: 'La Pradera', LC: 'La Carolina', IN: 'Iñaquito', JI: 'Jipijapa', LA: 'El Labrador',
  TYC: 'Talleres y Cocheras',
} as const;
export type Zona = keyof typeof ZONAS;

/** Valor interno del rol (se conserva por compatibilidad con Firestore y Power BI). */
export type Rol = 'Operador' | 'Supervisor' | 'Administrativo';
/** Nombre oficial que se muestra en toda la interfaz. */
export const ETIQUETA_ROL: Record<Rol, string> = {
  Operador: 'Operador o mantenedor',
  Supervisor: 'Supervisor',
  Administrativo: 'Administrativo',
};
export const etiquetaRol = (rol: Rol) => ETIQUETA_ROL[rol] ?? rol;
/** Solo el Operador o mantenedor y el Supervisor trabajan filtrados por su operadora. */
export const rolConOperadora = (rol: Rol) => rol !== 'Administrativo';
export type EstadoSenal = 'conectado' | 'sin_senal';
export type EstadoSemaforo = 'verde' | 'amarillo' | 'rojo';
export type EstadoActividad = 'pendiente' | 'en_progreso' | 'completada' | 'cancelada';
export type TipoTrabajo = 'preventivo' | 'correctivo';
export type Prioridad = 'alta' | 'media' | 'baja';
export type TipoObservacion = 'sin_novedad' | 'desgaste' | 'falla' | 'no_conformidad' | 'riesgo_seguridad';
/** ok = Cumple · nok = No cumple · observacion = Cumple con observación · no_aplica = N/A */
export type ResultadoItem = 'pendiente' | 'ok' | 'nok' | 'observacion' | 'no_aplica';
export const ETIQUETA_RESULTADO: Record<ResultadoItem, string> = {
  pendiente: 'Pendiente', ok: 'Cumple', nok: 'No cumple', observacion: 'Observación', no_aplica: 'No aplica',
};
export type EtapaFlujo = 'entrega' | 'recepcion' | 'verificacion' | 'aprobacion';
export const ETAPAS_FLUJO: EtapaFlujo[] = ['entrega', 'recepcion', 'verificacion', 'aprobacion'];

export interface Usuario {
  id_usuario: string;
  usuario: string;
  clave_demo?: string; // solo para la demo; no es autenticación real
  nombre: string;
  rol: Rol;
  operadora: Operadora | null; // null = visión global (Administrativo)
  turno_horario: string; // "HH:mm-HH:mm"
  break_horario: string;
  zona_base?: Zona; // estación donde suele estar el operador (para despacho en emergencias)
  senal?: EstadoSenal; // cobertura del dispositivo en campo (bajo tierra suele no haber Wi-Fi)
  senal_actualizada?: string; // ISO
}

export interface Pieza {
  id_pieza: string; // igual a mesh.name en el .glb
  operadora: Operadora;
  nombre_visible: string;
  sistema: string;
  ciclo_vida_km: number;
  km_actuales: number;
  porcentaje_vida_util: number; // vida útil RESTANTE, 0-100
  estado_semaforo: EstadoSemaforo;
  ultima_actualizacion: string; // ISO 8601
  unidad_vida?: 'km' | 'ciclos' | 'horas'; // equipos fijos no se miden en km
  zona?: Zona;
}

export interface ItemChecklist {
  id_item: string;
  descripcion: string;
  obligatorio: boolean;
  resultado: ResultadoItem;
  hallazgo?: string;
}

export interface PlanMantenimiento {
  id_plan: string;
  operadora: Operadora;
  sistema: string;
  nombre: string;
  frecuencia: 'semanal' | 'mensual' | 'trimestral' | 'semestral' | 'anual';
  ocupa_via: boolean;
  requiere_corte_energia: boolean;
  items: { id_item: string; descripcion: string; obligatorio: boolean }[];
}

export interface FirmaFlujo {
  etapa: EtapaFlujo;
  responsable: string;
  rol_responsable: 'mantenedor' | 'operador' | 'supervisor';
  fecha_hora: string;
  conforme: boolean;
  comentario?: string;
}

export interface Actividad {
  id_actividad: string;
  operadora: Operadora;
  operador_asignado: string; // id_usuario
  turno_horario: string;
  break_horario: string;
  id_pieza: string;
  nombre_pieza: string;
  descripcion: string;
  estado: EstadoActividad;
  fecha: string; // YYYY-MM-DD (fecha en que inicia el turno)
  tipo_trabajo?: TipoTrabajo;
  prioridad?: Prioridad;
  zona?: Zona;
  hora_inicio_plan?: string; // HH:mm
  hora_fin_plan?: string; // HH:mm
  ocupa_via?: boolean;
  requiere_corte_energia?: boolean;
  requiere_energia?: boolean; // pruebas que necesitan la zona energizada
  id_plan?: string;
  checklist?: ItemChecklist[];
  firmas?: FirmaFlujo[];
  origen?: 'plan' | 'emergencia' | 'administracion'; // quién la generó
  comunicados_radio?: string[]; // personas sin señal a quienes se les comunicó esta prioridad por radio
  id_escenario?: string;
  documento_origen?: string; // archivo de planificación del que salió (PDF, Excel, CSV, JSON)
  avisos_importacion?: string[]; // filas incompletas o dudosas: el supervisor las corrige en la bandeja
  // Trazabilidad del aviso de falla original (Excel del EOMMT), usada por los KPIs de la ficha.
  aviso_en?: string; // YYYY-MM-DDTHH:mm · hora_aviso
  inicio_en?: string; // YYYY-MM-DDTHH:mm · hora_inicio
  fin_en?: string; // YYYY-MM-DDTHH:mm · hora_entrega
  falla?: string; // tipo de falla («Fallo ATO», «Elemento faltante»…)
  ubicacion?: string; // ubicación original: activo = objeto + ubicación
  cerrada_origen?: boolean; // estado Terminado / Realizado en el sistema del Metro
}

/** Resumen de un informe previo que viaja dentro del informe nuevo (cadena de antecedentes). */
export interface Antecedente {
  id_informe: string;
  fecha: string;
  operador: string; // id_usuario
  nombre_pieza: string;
  relacion: 'pieza' | 'sistema' | 'zona';
  resumen: string;
  hallazgos: string[];
}
export const MAX_ANTECEDENTES = 4;

/**
 * Clima (Google Weather, referencia fija de Quito o simulado para la demo).
 * precipitacion_mm_h = lluvia de la última hora en mm, que equivale a litros por m² (1 mm = 1 L/m²).
 */
export interface Clima {
  temperatura_c: number;
  precipitacion_mm_h: number;
  prob_lluvia_pct: number; // máxima del día
  codigo_wmo: number;
  descripcion: string;
}

/** Escenario de emergencia compartido entre roles (un único documento "actual"). */
export interface Escenario {
  id_escenario: string;
  activo: boolean;
  preset: string;
  titulo: string;
  tipo: 'clima' | 'comunicaciones' | 'puertas';
  severidad: 1 | 2 | 3;
  zona_critica: Zona;
  zonas_afectadas: Zona[];
  clima_simulado: Clima | null; // null = se mantiene el clima real
  duracion_referencia_min: number; // duración histórica comparable (noticias) o supuesta
  referencia: string;
  iniciado: string; // ISO
  iniciado_por: string;
  // Cascada: la alerta llega primero al Administrativo; solo al validarla se difunde (activo = true).
  pendiente_validacion?: boolean;
  origen_alerta?: 'sensor' | 'ciudadano' | 'supervisor' | 'simulacion';
  validado_por?: string;
  validado_en?: string; // ISO
  comunicados_radio?: string[]; // operadores sin señal a quienes el supervisor avisó por radio
}

export interface Informe {
  id_informe: string;
  id_actividad: string;
  operadora: Operadora;
  operador_asignado: string;
  id_pieza: string;
  nombre_pieza: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  duracion_min: number;
  observaciones: string;
  foto_evidencia_url: string; // URL de Storage, data URL (respaldo) o ""
  costo_mantenimiento: number; // USD (supuesto)
  ahorro_estimado: number; // USD (supuesto)
  riesgo_score: number; // 0-100
  tipo_observacion?: TipoObservacion;
  tipo_trabajo?: TipoTrabajo;
  sistema?: string;
  zona?: Zona;
  checklist?: ItemChecklist[];
  cerrado_en?: string; // ISO del cierre (desempata informes del mismo turno)
  antecedentes?: Antecedente[]; // últimos 4 informes relacionados, del más reciente al más antiguo
  audio_nota?: string; // nota de voz adjunta (data URL) cuando el navegador no permite dictado
}

/**
 * Documento maestro de planificación de una empresa. Solo el Administrativo lo sube y lo consulta
 * (desde cualquier dispositivo, vía Firestore). Sus filas ya «masticadas» llegan como tareas por asignar
 * a la bandeja del Supervisor de esa empresa.
 */
export interface DocumentoPlanificacion {
  id_documento: string;
  operadora: Operadora;
  nombre_archivo: string;
  formato: 'PDF' | 'Excel' | 'CSV' | 'JSON';
  subido_por: string; // nombre del Administrativo
  subido_en: string; // ISO
  total_actividades: number;
  avisos: string[];
  /** Resumen fila a fila (lo que se puede liberar por partes al Supervisor). */
  filas: { id_actividad: string; fecha: string; hora_inicio?: string; hora_fin?: string; descripcion: string; zona?: Zona; prioridad?: Prioridad }[];
  /** Original en Base64 solo si es pequeño (≤ 600 KB) para no superar 1 MiB por documento de Firestore. */
  archivo_base64?: string;
  archivado?: boolean;
}

export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada';
export type TipoIncidencia = 'lluvia' | 'inundacion' | 'falla' | 'otro';
export const ETIQUETA_INCIDENCIA: Record<TipoIncidencia, string> = {
  lluvia: 'Lluvia', inundacion: 'Inundación', falla: 'Falla', otro: 'Otro',
};
/**
 * Solicitud que llega a la bandeja del Administrativo. Dos clases en la misma colección `solicitudes`:
 *  · permiso (por defecto): el Supervisor pide revisar una parte de la planificación maestra.
 *  · incidencia: el Operador o mantenedor o el Supervisor reporta lluvia, inundación, falla u otro desde campo;
 *    al confirmarla el Administrativo, baja en cascada al Supervisor y a su cuadrilla como tarea prioritaria.
 */
export interface SolicitudPermiso {
  clase?: 'permiso' | 'incidencia';
  tipo_incidencia?: TipoIncidencia;
  zona?: Zona;
  rol_solicitante?: Rol;
  foto_base64?: string; // foto opcional comprimida (sin Cloud Storage)
  id_actividad_generada?: string[]; // tareas prioritarias creadas al confirmar
  id_solicitud: string;
  id_documento: string;
  nombre_documento: string;
  operadora: Operadora;
  solicitante: string; // id_usuario
  nombre_solicitante: string;
  parte: string; // p. ej. "Semana 2", "Quitumbe", "frenos" (filtra las filas liberadas)
  motivo: string;
  estado: EstadoSolicitud;
  creada_en: string;
  resuelta_por?: string;
  resuelta_en?: string;
}

export const COLECCIONES = ['piezas', 'actividades', 'informes', 'usuarios', 'planes', 'escenarios', 'planificaciones', 'solicitudes'] as const;
export type Coleccion = (typeof COLECCIONES)[number];

export interface DocumentoPorColeccion {
  piezas: Pieza;
  actividades: Actividad;
  informes: Informe;
  usuarios: Usuario;
  planes: PlanMantenimiento;
  escenarios: Escenario;
  planificaciones: DocumentoPlanificacion;
  solicitudes: SolicitudPermiso;
}

export const CAMPO_ID: { [C in Coleccion]: keyof DocumentoPorColeccion[C] & string } = {
  piezas: 'id_pieza',
  actividades: 'id_actividad',
  informes: 'id_informe',
  usuarios: 'id_usuario',
  planes: 'id_plan',
  escenarios: 'id_escenario',
  planificaciones: 'id_documento',
  solicitudes: 'id_solicitud',
};

/** Orden geográfico de la Primera Línea, de sur a norte (15 estaciones, 22 km). */
export const LINEA: Exclude<Zona, 'TYC'>[] = ['QU', 'MV', 'SO', 'CA', 'RE', 'MA', 'SF', 'AL', 'EJ', 'UC', 'PR', 'LC', 'IN', 'JI', 'LA'];
