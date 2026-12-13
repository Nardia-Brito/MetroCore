// Lógica de emergencias de MetroCore: escenarios de simulación, probabilidad de incidente,
// criticidad por estación, personal disponible, carga del día y comparador con noticias reales.
// Todas las fórmulas están escritas aquí, a la vista, para poder explicarlas al jurado.
import {
  LINEA, ZONAS, type Actividad, type Clima, type EstadoSemaforo, type Escenario, type Informe, type Pieza,
  type Prioridad, type Usuario, type Zona,
} from '../types/metro';
import { sumarDias } from './fechas';

// ---------------------------------------------------------------------
// Escenarios de simulación (1 clic en la demo)
// ---------------------------------------------------------------------

export type PresetEscenario = Omit<Escenario, 'id_escenario' | 'activo' | 'iniciado' | 'iniciado_por'>;

export const PRESETS: PresetEscenario[] = [
  {
    preset: 'tormenta_ma',
    titulo: 'Tormenta eléctrica y lluvia intensa en La Magdalena',
    tipo: 'clima',
    severidad: 3,
    zona_critica: 'MA',
    zonas_afectadas: ['RE', 'SF'],
    clima_simulado: {
      temperatura_c: 10, precipitacion_mm_h: 22, prob_lluvia_pct: 98, codigo_wmo: 95,
      descripcion: 'Tormenta eléctrica con lluvia intensa',
    },
    duracion_referencia_min: 120,
    referencia: 'Supuesto del equipo (no hay tormenta en las noticias). Tramo Magdalena–El Recreo con fisuras y reducción de velocidad (feb 2025).',
  },
  {
    preset: 'pcc_qu',
    titulo: 'Saturación de comunicaciones hacia el PCC desde Quitumbe',
    tipo: 'comunicaciones',
    severidad: 3,
    zona_critica: 'QU',
    zonas_afectadas: ['MV', 'SO'],
    clima_simulado: null,
    duracion_referencia_min: 380,
    referencia: '20 abr 2026: equipo en Quitumbe saturó enlaces del PCC; 6 h 20 min sin servicio comercial.',
  },
  {
    preset: 'puertas_ma',
    titulo: 'Fallo de puertas y tren detenido en La Magdalena',
    tipo: 'puertas',
    severidad: 2,
    zona_critica: 'MA',
    zonas_afectadas: ['RE', 'SF'],
    clima_simulado: null,
    duracion_referencia_min: 38,
    referencia: '9 may 2025: fallo de puertas y unidad T511 detenida; cierre temporal de La Magdalena (14:49–15:27).',
  },
];

// ---------------------------------------------------------------------
// Clima → probabilidad de incidente hoy
// ---------------------------------------------------------------------

export const esTormenta = (c: Clima) => c.codigo_wmo >= 95;

// ---------------------------------------------------------------------
// Lluvia como cantidad de agua: 1 mm de lluvia = 1 litro por cada m²
// ---------------------------------------------------------------------

/**
 * SUPUESTO DEL EQUIPO (editable solo aquí): área de captación de cada estación en m², es decir, la superficie
 * cuya lluvia termina entrando o drenando hacia la estación (accesos, lucernarios, rejillas y vereda inmediata).
 * Por defecto 2 500 m²; las estaciones con más accesos o en zona baja llevan un valor mayor.
 */
export const AREA_CAPTACION_POR_DEFECTO_M2 = 2500;
export const AREA_CAPTACION_M2: Partial<Record<Zona, number>> = {
  QU: 4000, // estación de transferencia con plaza y terminal
  MA: 3500, // zona baja del tramo Magdalena–El Recreo
  RE: 3000,
  SF: 3000, // centro histórico, calles en pendiente
  LA: 4000, // terminal norte
};
export const areaCaptacion = (z: Zona) => AREA_CAPTACION_M2[z] ?? AREA_CAPTACION_POR_DEFECTO_M2;

/** Lluvia de la última hora en litros por m² (mismo número que los mm). */
export const litrosPorM2 = (c: Clima | null) => (c ? c.precipitacion_mm_h : 0);

/** Caudal estimado de agua hacia la estación (L/s) = L/m² en la última hora × área de captación ÷ 3 600 s. */
export const caudalEstacionLs = (c: Clima | null, z: Zona) => Math.round(((litrosPorM2(c) * areaCaptacion(z)) / 3600) * 10) / 10;

// ---------------------------------------------------------------------
// Probabilidad de incidente hoy (se puede abrir: cada factor con su dato)
// ---------------------------------------------------------------------

export interface FactorProbabilidad {
  id: 'base' | 'prob_lluvia' | 'agua' | 'tormenta' | 'piezas' | 'escenario';
  etiqueta: string;
  dato: string;
  puntos: number;
}

/** Factores de la probabilidad con el dato que los forma. Su suma (acotada 3–95 %) es la probabilidad. */
export function factoresProbabilidad(clima: Clima | null, piezas: Pieza[], escenario: Escenario | null): FactorProbabilidad[] {
  const rojas = piezas.filter((p) => p.estado_semaforo === 'rojo').length;
  const agua = litrosPorM2(clima);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return [
    { id: 'base', etiqueta: 'Base de operación diaria', dato: 'riesgo mínimo de cualquier jornada', puntos: 5 },
    { id: 'prob_lluvia', etiqueta: 'Probabilidad de lluvia del día', dato: clima ? `${clima.prob_lluvia_pct} %` : 'sin dato', puntos: r1(clima ? 0.25 * clima.prob_lluvia_pct : 0) },
    { id: 'agua', etiqueta: 'Agua caída en la última hora', dato: `${agua.toLocaleString('es-EC')} L por m²`, puntos: r1(Math.min(25, 4 * agua)) },
    { id: 'tormenta', etiqueta: 'Tormenta eléctrica', dato: clima && esTormenta(clima) ? 'sí' : 'no', puntos: clima && esTormenta(clima) ? 20 : 0 },
    { id: 'piezas', etiqueta: 'Piezas en rojo (≤ 30 % de vida útil)', dato: `${rojas} pieza(s)`, puntos: Math.min(15, 3 * rojas) },
    { id: 'escenario', etiqueta: 'Emergencia activa', dato: escenario?.activo ? `${escenario.titulo} · severidad ${escenario.severidad}/3` : 'ninguna', puntos: escenario?.activo ? 10 * escenario.severidad : 0 },
  ];
}

/** Aporte del clima en puntos: probabilidad de lluvia del día, agua caída en la última hora y tormenta. */
export function aporteClima(c: Clima | null): number {
  return factoresProbabilidad(c, [], null).filter((f) => ['prob_lluvia', 'agua', 'tormenta'].includes(f.id)).reduce((s, f) => s + f.puntos, 0);
}

export function probabilidadIncidente(clima: Clima | null, piezas: Pieza[], escenario: Escenario | null): number {
  const p = factoresProbabilidad(clima, piezas, escenario).reduce((s, f) => s + f.puntos, 0);
  return Math.round(Math.min(95, Math.max(3, p)));
}

// ---------------------------------------------------------------------
// Criticidad por estación (semáforo de la línea)
// ---------------------------------------------------------------------

export interface CriticidadEstacion {
  zona: Zona;
  nombre: string;
  puntaje: number; // 0-100
  estado: EstadoSemaforo;
  motivos: string[];
  rojas: number;
  amarillas: number;
  correctivos30d: number;
  trabajosHoy: number;
}

export const FORMULA_ESTACION =
  'Puntaje de estación = 10·piezas en rojo + 4·piezas en amarillo + 5·correctivos de los últimos 30 días'
  + ' + 0,3·aporte del clima + 40 si es la estación crítica del escenario (20 si es contigua) · tope 100.'
  + ' Semáforo: rojo ≥ 50, amarillo ≥ 25, verde < 25.';

export const semaforoEstacion = (puntaje: number): EstadoSemaforo => (puntaje >= 50 ? 'rojo' : puntaje >= 25 ? 'amarillo' : 'verde');

export function criticidadEstaciones(
  piezas: Pieza[], informes: Informe[], actividades: Actividad[], clima: Clima | null, escenario: Escenario | null, hoy: string,
): CriticidadEstacion[] {
  const desde = sumarDias(hoy, -30);
  const clim = aporteClima(clima);
  return LINEA.map((zona) => {
    const pz = piezas.filter((p) => p.zona === zona);
    const rojas = pz.filter((p) => p.estado_semaforo === 'rojo').length;
    const amarillas = pz.filter((p) => p.estado_semaforo === 'amarillo').length;
    const correctivos30d = informes.filter((i) => i.zona === zona && i.tipo_trabajo === 'correctivo' && i.fecha >= desde).length;
    const trabajosHoy = actividades.filter((a) => a.zona === zona && a.fecha === hoy && a.estado !== 'cancelada').length;
    const activo = escenario?.activo ? escenario : null;
    const esCritica = activo?.zona_critica === zona;
    const esContigua = !!activo?.zonas_afectadas.includes(zona);
    const motivos: string[] = [];
    if (rojas) motivos.push(`${rojas} pieza(s) en rojo`);
    if (amarillas) motivos.push(`${amarillas} en amarillo`);
    if (correctivos30d) motivos.push(`${correctivos30d} correctivo(s) en 30 días`);
    if (esCritica) motivos.push(`estación crítica: ${activo!.titulo}`);
    else if (esContigua) motivos.push('contigua a la emergencia');
    const puntaje = Math.round(Math.min(100,
      10 * rojas + 4 * amarillas + 5 * correctivos30d + 0.3 * clim + (esCritica ? 40 : esContigua ? 20 : 0)));
    return {
      zona, nombre: ZONAS[zona], puntaje, estado: semaforoEstacion(puntaje), motivos,
      rojas, amarillas, correctivos30d, trabajosHoy,
    };
  });
}

/** Pieza tal como se ve en el modelo 3D de una estación: sinAlertaAqui = no está ni tuvo correctivos en ella. */
export type PiezaEnEstacion = Pieza & { sinAlertaAqui?: boolean };

/**
 * Colores del modelo 3D de una estación (mismo criterio que su semáforo):
 *  · pieza ubicada en la estación → su semáforo real de vida útil;
 *  · pieza con correctivo en la estación en los últimos 30 días → al menos amarillo;
 *  · el resto (otras estaciones o sin estación) → verde, marcada como «sin alerta en esta estación».
 * Así una estación verde se ve toda en verde y cada estación muestra sus propios problemas.
 */
export function piezasDeEstacion(piezas: Pieza[], zona: Zona, informes: Informe[], hoy: string): PiezaEnEstacion[] {
  const desde = sumarDias(hoy, -30);
  const conCorrectivo = new Set(informes
    .filter((i) => i.zona === zona && i.tipo_trabajo === 'correctivo' && i.fecha >= desde && i.fecha <= hoy)
    .map((i) => i.id_pieza));
  return piezas.map((p) => {
    if (p.zona === zona) {
      return conCorrectivo.has(p.id_pieza) && p.estado_semaforo === 'verde' ? { ...p, estado_semaforo: 'amarillo' } : p;
    }
    if (conCorrectivo.has(p.id_pieza)) return { ...p, estado_semaforo: p.estado_semaforo === 'rojo' ? 'rojo' : 'amarillo' };
    return { ...p, estado_semaforo: 'verde', sinAlertaAqui: true };
  });
}

/** La más crítica: la del escenario activo si existe; si no, la de mayor puntaje. */
export function estacionMasCritica(estaciones: CriticidadEstacion[], escenario: Escenario | null): CriticidadEstacion | undefined {
  if (escenario?.activo) {
    const e = estaciones.find((x) => x.zona === escenario.zona_critica);
    if (e) return e;
  }
  return [...estaciones].sort((a, b) => b.puntaje - a.puntaje)[0];
}

// ---------------------------------------------------------------------
// Personal: disponibles vs. asignados en una estación
// ---------------------------------------------------------------------

export interface PersonalEstacion {
  asignados: { usuario: Usuario; actividad: Actividad }[];
  disponibles: Usuario[];
  enOtrasEstaciones: Usuario[]; // libres, pero con base en otra estación
}

const ocupada = (a: Actividad) => a.estado === 'pendiente' || a.estado === 'en_progreso';

/**
 * Asignado = tiene una tarea pendiente o en curso hoy (en cualquier estación).
 * Disponible = operador sin tarea activa hoy con base en la estación; el resto de libres se listan aparte.
 */
export function personalEnEstacion(zona: Zona, usuarios: Usuario[], actividades: Actividad[], hoy: string): PersonalEstacion {
  const operadores = usuarios.filter((u) => u.rol === 'Operador');
  const activaDe = (u: Usuario) => actividades.find((a) => a.operador_asignado === u.id_usuario && a.fecha === hoy && ocupada(a));
  const asignados = operadores
    .map((u) => ({ usuario: u, actividad: activaDe(u) }))
    .filter((x): x is { usuario: Usuario; actividad: Actividad } => !!x.actividad && (x.actividad.zona === zona || x.usuario.zona_base === zona));
  const libres = operadores.filter((u) => !activaDe(u));
  return {
    asignados,
    disponibles: libres.filter((u) => u.zona_base === zona),
    enOtrasEstaciones: libres.filter((u) => u.zona_base !== zona),
  };
}

// ---------------------------------------------------------------------
// Operador: carga del día y tarea más prioritaria
// ---------------------------------------------------------------------

const PESO_PRIORIDAD: Record<Prioridad, number> = { alta: 2, media: 1, baja: 0.5 };

export type NivelCarga = 'tranquilo' | 'moderado' | 'pesado';

export const FORMULA_CARGA = 'Carga = Σ pendientes (alta 2 · media 1 · baja 0,5) + 1 si hay emergencia activa. Tranquilo ≤ 2 · moderado ≤ 4 · pesado > 4.';

export function cargaDelDia(pendientes: Actividad[], escenario: Escenario | null): { valor: number; nivel: NivelCarga } {
  const valor = pendientes.reduce((s, a) => s + PESO_PRIORIDAD[a.prioridad ?? 'media'], 0) + (escenario?.activo ? 1 : 0);
  return { valor, nivel: valor <= 2 ? 'tranquilo' : valor <= 4 ? 'moderado' : 'pesado' };
}

/** Puntaje de urgencia: prioridad + emergencia + estación crítica + pieza en rojo. */
export function urgencia(a: Actividad, escenario: Escenario | null, piezas: Pieza[]): number {
  const base = { alta: 30, media: 20, baja: 10 }[a.prioridad ?? 'media'];
  const emergencia = a.origen === 'emergencia' || a.origen === 'administracion' ? 50 : 0;
  const zonaCritica = escenario?.activo && a.zona === escenario.zona_critica ? 20 : escenario?.activo && a.zona && escenario.zonas_afectadas.includes(a.zona) ? 10 : 0;
  const roja = piezas.find((p) => p.id_pieza === a.id_pieza)?.estado_semaforo === 'rojo' ? 10 : 0;
  return base + emergencia + zonaCritica + roja;
}

export function tareaPrioritaria(pendientes: Actividad[], escenario: Escenario | null, piezas: Pieza[]): Actividad | undefined {
  return [...pendientes].sort((a, b) => urgencia(b, escenario, piezas) - urgencia(a, escenario, piezas))[0];
}

// ---------------------------------------------------------------------
// Comparador: noticias reales vs. tiempo estimado con MetroCore
// ---------------------------------------------------------------------

/** Fuente: Informe_interrupciones_Metro_de_Quito_actualizado.pdf (10 dic 2026). */
export const VIAJES_DIARIOS_2025 = 174_092;
export const HORAS_OPERACION = 17;
export const VIAJES_POR_HORA = VIAJES_DIARIOS_2025 / HORAS_OPERACION; // ≈ 10 240
export const TARIFA_USD = 0.45;

export type TipoIncidente = 'comunicaciones' | 'puertas' | 'clima';

export interface IncidenteNoticia {
  id: string;
  fecha: string;
  titulo: string;
  tipo: TipoIncidente;
  zona: Zona | null; // null = toda la red, sin estación de origen publicada
  duracion_min: number; // duración publicada (o tramo comparable)
  alcance: number; // fracción de la red sin servicio (1 = toda la línea)
  detalle: string;
  fuente: string;
}

export const INCIDENTES_NOTICIAS: IncidenteNoticia[] = [
  {
    id: 'INC-2024-02-09', fecha: '2024-02-09', titulo: 'Suspensión por falla de comunicaciones', tipo: 'comunicaciones', zona: null,
    duracion_min: 64, alcance: 1,
    detalle: '20:45–21:49, segunda suspensión en dos semanas; evacuación y refuerzo de Trolebús y Ecovía. Horario nocturno: el promedio uniforme sobreestima los viajes.',
    fuente: 'PRIMICIAS, 9 feb 2024',
  },
  {
    id: 'INC-2024-03-21', fecha: '2024-03-21', titulo: 'Cierre de toda la red (Mac Flapping)', tipo: 'comunicaciones', zona: null,
    duracion_min: 130, alcance: 1,
    detalle: '12:45–14:55. Evento en el sistema de comunicaciones; reinicio de sistemas para operar con seguridad.',
    fuente: 'Quito Informa y PRIMICIAS, mar 2024; boletín estadístico 03-2024',
  },
  {
    id: 'INC-2025-05-09', fecha: '2025-05-09', titulo: 'Fallo de puertas y tren T511 detenido', tipo: 'puertas', zona: 'MA',
    duracion_min: 38, alcance: 0.4,
    detalle: 'Alerta 14:49, normalización ~15:27. Cierre temporal de La Magdalena; servicio por tramos (Quitumbe–El Recreo y Labrador–San Francisco). Alcance 40 %: supuesto.',
    fuente: 'PRIMICIAS y Quito Informa, 9–10 may 2025',
  },
  {
    id: 'INC-2026-04-20', fecha: '2026-04-20', titulo: 'Suspensión por enlaces del Puesto de Control Central', tipo: 'comunicaciones', zona: 'QU',
    duracion_min: 380, alcance: 1,
    detalle: 'Alertas desde 02:30; sin servicio comercial desde 05:30 hasta la reanudación parcial (~11:40–12:00). Normalidad total ~16:35 (no incluida).',
    fuente: 'Metro de Quito y PRIMICIAS, 20–22 abr 2026',
  },
];

export const FASES = ['deteccion', 'despacho', 'reparacion', 'verificacion'] as const;
export type Fase = (typeof FASES)[number];

export const NOMBRE_FASE: Record<Fase, string> = {
  deteccion: 'Detección y diagnóstico',
  despacho: 'Despacho y reasignación de cuadrilla',
  reparacion: 'Reparación',
  verificacion: 'Verificación y restablecimiento',
};

/** Reparto supuesto de la duración en fases, por tipo de incidente (suma 1). */
export const REPARTO_FASES: Record<TipoIncidente, Record<Fase, number>> = {
  comunicaciones: { deteccion: 0.2, despacho: 0.2, reparacion: 0.45, verificacion: 0.15 },
  puertas: { deteccion: 0.15, despacho: 0.35, reparacion: 0.35, verificacion: 0.15 },
  clima: { deteccion: 0.15, despacho: 0.4, reparacion: 0.3, verificacion: 0.15 },
};

/** Reducción que aporta MetroCore en cada fase, y por qué. */
export const REDUCCION_FASE: Record<Fase, { pct: number; porque: string }> = {
  deteccion: { pct: 0.6, porque: 'alerta automática por clima/semáforo y Hermes sugiere la causa con casos Top-1/Top-2' },
  despacho: { pct: 0.45, porque: 've personal disponible por estación y reasigna con 1 clic' },
  reparacion: { pct: 0.2, porque: 'checklist del plan y solución del caso similar a mano' },
  verificacion: { pct: 0.35, porque: 'entrega, recepción, verificación y aprobación digitales' },
};

/** Con clima adverso el despacho rinde menos (accesos y vías más lentos). */
export const FACTOR_CLIMA_DESPACHO = 0.8;

export const FORMULA_COMPARADOR =
  'T_MetroCore = Σ_f D · s_f · (1 − k · r_f · c_f). D = duración publicada; s_f = parte de la duración en la fase f;'
  + ' r_f = reducción de MetroCore en la fase; k = adopción efectiva (0–100 %); c_f = 0,8 en despacho con clima adverso, si no 1.'
  + ` Ahorro = D − T. Viajes protegidos = ahorro (h) × ${Math.round(VIAJES_POR_HORA).toLocaleString('es-EC')} viajes/h × alcance.`
  + ` USD = viajes × ${TARIFA_USD}. Cálculo propio orientativo, no pérdidas verificadas.`;

export interface ResultadoComparacion {
  incidente: IncidenteNoticia;
  historico_min: number;
  metrocore_min: number;
  ahorro_min: number;
  ahorro_pct: number;
  viajes_historicos: number;
  viajes_protegidos: number;
  usd_protegidos: number;
  fases: { fase: Fase; historico: number; metrocore: number }[];
}

export function compararIncidente(inc: IncidenteNoticia, adopcion = 0.8, climaAdverso = inc.tipo === 'clima'): ResultadoComparacion {
  const k = Math.min(1, Math.max(0, adopcion));
  const fases = FASES.map((fase) => {
    const historico = inc.duracion_min * REPARTO_FASES[inc.tipo][fase];
    const c = fase === 'despacho' && climaAdverso ? FACTOR_CLIMA_DESPACHO : 1;
    return { fase, historico, metrocore: historico * (1 - k * REDUCCION_FASE[fase].pct * c) };
  });
  const metrocore = fases.reduce((s, f) => s + f.metrocore, 0);
  const ahorro = inc.duracion_min - metrocore;
  const hist = redondearSumando(fases.map((f) => f.historico), inc.duracion_min);
  const mc = redondearSumando(fases.map((f) => f.metrocore), Math.round(metrocore));
  const viajesH = (inc.duracion_min / 60) * VIAJES_POR_HORA * inc.alcance;
  const viajesP = (ahorro / 60) * VIAJES_POR_HORA * inc.alcance;
  return {
    incidente: inc,
    historico_min: inc.duracion_min,
    metrocore_min: Math.round(metrocore),
    ahorro_min: Math.round(ahorro),
    ahorro_pct: Math.round((ahorro / inc.duracion_min) * 100),
    viajes_historicos: Math.round(viajesH),
    viajes_protegidos: Math.round(viajesP),
    usd_protegidos: Math.round(viajesP * TARIFA_USD),
    fases: fases.map((f, i) => ({ fase: f.fase, historico: hist[i], metrocore: mc[i] })),
  };
}

/** Redondea a enteros conservando la suma (método del mayor resto), para que el desglose cuadre con el total. */
export function redondearSumando(valores: number[], total: number): number[] {
  const base = valores.map(Math.floor);
  let falta = total - base.reduce((s, v) => s + v, 0);
  const orden = valores.map((v, i) => ({ i, resto: v - Math.floor(v) })).sort((a, b) => b.resto - a.resto);
  for (const { i } of orden) {
    if (falta <= 0) break;
    base[i]++;
    falta--;
  }
  return base;
}

/** El escenario simulado en curso, expresado como incidente comparable. */
export function incidenteDeEscenario(e: Escenario): IncidenteNoticia {
  return {
    id: `SIM-${e.preset}`, fecha: e.iniciado.slice(0, 10), titulo: `Simulación: ${e.titulo}`, tipo: e.tipo, zona: e.zona_critica,
    duracion_min: e.duracion_referencia_min, alcance: e.severidad === 3 ? 1 : 0.4, detalle: e.referencia, fuente: 'Simulación MetroCore',
  };
}

export const nombreZonaIncidente = (i: IncidenteNoticia) => (i.zona ? ZONAS[i.zona] : 'Toda la línea');

export const formatoMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min` : `${Math.round(m)} min`);

/** CSV del comparador (UTF-8 con BOM) para revisar junto con los reportes operativos. */
export function comparadorCSV(resultados: ResultadoComparacion[], adopcion: number): string {
  const cab = [
    'id', 'fecha', 'incidente', 'tipo', 'estacion', 'alcance_red', 'duracion_historica_min', 'duracion_metrocore_min',
    'ahorro_min', 'ahorro_pct', ...FASES.flatMap((f) => [`${f}_hist_min`, `${f}_metrocore_min`]),
    'viajes_potenciales_historicos', 'viajes_protegidos', 'usd_recaudacion_protegida', 'adopcion_k', 'fuente', 'formula',
  ];
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const filas = resultados.map((r) => [
    r.incidente.id, r.incidente.fecha, r.incidente.titulo, r.incidente.tipo, nombreZonaIncidente(r.incidente), r.incidente.alcance,
    r.historico_min, r.metrocore_min, r.ahorro_min, r.ahorro_pct, ...r.fases.flatMap((f) => [f.historico, f.metrocore]),
    r.viajes_historicos, r.viajes_protegidos, r.usd_protegidos, adopcion, r.incidente.fuente, FORMULA_COMPARADOR,
  ].map(esc).join(','));
  return '﻿' + [cab.join(','), ...filas].join('\r\n');
}
