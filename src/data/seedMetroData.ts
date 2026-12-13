// Datos DEMO ficticios. Usan la codificación del glosario (estaciones, ATO/ATP, circuitos
// de vía, pozos de bombeo), pero ciclos, costos y planes son supuestos del equipo.
import {
  OPERADORAS,
  type Actividad, type DocumentoPlanificacion, type DocumentoPorColeccion, type Informe, type ItemChecklist, type Operadora,
  type Pieza, type PlanMantenimiento, type SolicitudPermiso, type TipoObservacion, type TipoTrabajo, type Usuario, type Zona,
} from '../types/metro';
import { actualizarEstadoPieza } from '../utils/piezas';
import { aMinutos, duracionMin, fechaTurno, sumarDias } from '../utils/fechas';
import { costoMantenimiento, estimarAhorro, puntajeRiesgo } from '../utils/mlEngine';

const CLAVE = 'demo2026';

const usuario = (
  id_usuario: string, usr: string, nombre: string, rol: Usuario['rol'],
  operadora: Operadora | null, turno_horario: string, break_horario: string, zona_base?: Zona,
): Usuario => ({
  id_usuario, usuario: usr, clave_demo: CLAVE, nombre, rol, operadora, turno_horario, break_horario,
  ...(zona_base ? { zona_base } : {}),
});

export const usuariosSeed: Usuario[] = [
  usuario('USR-OP-CAF', 'operador.caf', 'Andrea Quishpe', 'Operador', 'CAF', '22:00-06:00', '02:00-02:30', 'TYC'),
  usuario('USR-OP-ALS', 'operador.alstom', 'Marco Tipán', 'Operador', 'ALSTOM', '22:00-06:00', '01:30-02:00', 'MA'),
  usuario('USR-OP-CFM', 'operador.cfmq', 'Lucía Andrade', 'Operador', 'CFMQ', '22:00-06:00', '02:30-03:00', 'MV'),
  // Cuadrillas adicionales: permiten ver personal disponible vs. asignado por estación.
  usuario('USR-OP-CAF2', 'operador.caf2', 'Byron Chicaiza', 'Operador', 'CAF', '22:00-06:00', '02:30-03:00', 'MA'),
  usuario('USR-OP-CAF3', 'operador.caf3', 'Carla Guamán', 'Operador', 'CAF', '22:00-06:00', '01:30-02:00', 'QU'),
  usuario('USR-OP-ALS2', 'operador.alstom2', 'Diana Pazmiño', 'Operador', 'ALSTOM', '22:00-06:00', '02:00-02:30', 'SF'),
  usuario('USR-OP-ALS3', 'operador.alstom3', 'Esteban Ruiz', 'Operador', 'ALSTOM', '22:00-06:00', '02:30-03:00', 'RE'),
  usuario('USR-OP-CFM2', 'operador.cfmq2', 'Fernando Llumiquinga', 'Operador', 'CFMQ', '22:00-06:00', '01:30-02:00', 'MA'),
  usuario('USR-OP-CFM3', 'operador.cfmq3', 'Gina Toapanta', 'Operador', 'CFMQ', '22:00-06:00', '02:00-02:30', 'EJ'),
  usuario('USR-SU-CAF', 'supervisor.caf', 'Diego Salazar', 'Supervisor', 'CAF', '21:00-05:00', '01:00-01:30'),
  usuario('USR-SU-ALS', 'supervisor.alstom', 'Paola Cevallos', 'Supervisor', 'ALSTOM', '21:00-05:00', '01:00-01:30'),
  usuario('USR-SU-CFM', 'supervisor.cfmq', 'Jorge Villacís', 'Supervisor', 'CFMQ', '21:00-05:00', '01:00-01:30'),
  usuario('USR-ADM', 'admin', 'Gabriela Mora', 'Administrativo', null, '08:00-17:00', '13:00-14:00'),
].map((u) => (u.rol !== 'Operador' ? u
  // Demo de cobertura: dos cuadrillas trabajan bajo tierra sin señal; el resto está conectado.
  : { ...u, senal: ['USR-OP-CAF3', 'USR-OP-CFM2'].includes(u.id_usuario) ? 'sin_senal' as const : 'conectado' as const }));

type FilaPieza = [string, Operadora, string, string, number, number, Pieza['unidad_vida'], Zona];

// id_pieza | operadora | nombre | sistema | ciclo | uso actual | unidad | zona
const filasPiezas: FilaPieza[] = [
  ['bogie_01', 'CAF', 'Bogie motor UT-05', 'Rodadura', 600000, 262000, 'km', 'TYC'],
  ['freno_01', 'CAF', 'Pastillas de freno UT-05', 'Freno', 120000, 84000, 'km', 'TYC'],
  ['rueda_01', 'CAF', 'Rueda monobloque UT-10', 'Rodadura', 300000, 247000, 'km', 'TYC'],
  ['pantografo_01', 'CAF', 'Pantógrafo UT-10', 'Captación de energía', 200000, 118000, 'km', 'TYC'],
  ['puerta_01', 'CAF', 'Mecanismo de puerta EDCU UT-14', 'Puertas', 250000, 96000, 'km', 'TYC'],
  ['compresor_01', 'CAF', 'Compresor de aire UT-17', 'Neumática', 180000, 61000, 'km', 'TYC'],
  ['atp_01', 'ALSTOM', 'Equipo embarcado ATP/ATO UT-05', 'ATC embarcado', 250000, 198000, 'horas', 'TYC'],
  ['baliza_01', 'ALSTOM', 'Baliza de vía San Francisco', 'Señalización de vía', 100000, 38000, 'horas', 'SF'],
  ['circuito_via_01', 'ALSTOM', 'Circuito de vía CVMA113', 'Detección de tren', 60000, 33000, 'horas', 'MA'],
  ['aguja_01', 'ALSTOM', 'Motor de aguja AQU101', 'Aparatos de vía', 200000, 148000, 'ciclos', 'QU'],
  ['enclavamiento_01', 'ALSTOM', 'Enclavamiento El Labrador', 'Enclavamiento', 120000, 30000, 'horas', 'LA'],
  ['senal_01', 'ALSTOM', 'Señal luminosa Quitumbe', 'Señales', 50000, 41000, 'horas', 'QU'],
  ['catenaria_01', 'CFMQ', 'Catenaria rígida tramo El Recreo', 'Energía de tracción', 500000, 210000, 'ciclos', 'RE'],
  ['subestacion_01', 'CFMQ', 'Subestación de tracción La Magdalena', 'Energía de tracción', 80000, 44000, 'horas', 'MA'],
  ['bomba_01', 'CFMQ', 'Bomba de pozo PB1-MV', 'Bombeo', 20000, 15800, 'horas', 'MV'],
  ['ventilador_01', 'CFMQ', 'Ventilador de pozo San Francisco', 'Ventilación', 40000, 12500, 'horas', 'SF'],
  ['escalera_01', 'CFMQ', 'Escalera mecánica El Ejido', 'Electromecánica', 30000, 21900, 'horas', 'EJ'],
  ['cctv_01', 'CFMQ', 'Cámara CCTV Iñaquito', 'Telecomunicaciones', 45000, 9000, 'horas', 'IN'],
];

export const piezasSeed: Pieza[] = filasPiezas.map(
  ([id_pieza, operadora, nombre_visible, sistema, ciclo_vida_km, km_actuales, unidad_vida, zona]) =>
    actualizarEstadoPieza({
      id_pieza, operadora, nombre_visible, sistema, ciclo_vida_km, km_actuales, unidad_vida, zona,
      porcentaje_vida_util: 0, estado_semaforo: 'verde', ultima_actualizacion: '',
    }),
);

const plan = (
  id_plan: string, operadora: Operadora, sistema: string, nombre: string,
  frecuencia: PlanMantenimiento['frecuencia'], ocupa_via: boolean, requiere_corte_energia: boolean,
  pasos: string[],
): PlanMantenimiento => ({
  id_plan, operadora, sistema, nombre, frecuencia, ocupa_via, requiere_corte_energia,
  items: pasos.map((descripcion, i) => ({ id_item: `${id_plan}-${String(i).padStart(2, '0')}`, descripcion, obligatorio: true })),
});

export const planesSeed: PlanMantenimiento[] = [
  plan('PLAN-CAF-FRENO', 'CAF', 'Freno', 'Inspección del sistema de freno', 'mensual', false, true,
    ['Inmovilizar y señalizar la unidad', 'Medir espesor de pastillas', 'Revisar discos y fisuras',
      'Verificar fugas neumáticas y BCU', 'Prueba funcional de freno de servicio y emergencia']),
  plan('PLAN-CAF-ROD', 'CAF', 'Rodadura', 'Inspección de bogie y ruedas', 'trimestral', false, true,
    ['Calzar la unidad', 'Medir perfil y diámetro de rueda', 'Revisar suspensión y amortiguadores',
      'Verificar par de apriete', 'Lubricar y registrar hallazgos']),
  plan('PLAN-ALS-VIA', 'ALSTOM', 'Detección de tren', 'Verificación de circuito de vía y balizas', 'mensual', true, false,
    ['Autorización de ingreso a vía del PCC', 'Inspeccionar conexiones y cableado', 'Medir niveles de señal',
      'Prueba de ocupación y liberación', 'Confirmar restablecimiento con PCC']),
  plan('PLAN-CFM-PB', 'CFMQ', 'Bombeo', 'Mantenimiento de pozos de bombeo (MBP)', 'mensual', false, false,
    ['MBP-00 Inicio', 'MBP-01 Accesos', 'MBP-02 Tuberías de impulsión', 'MBP-03 Bombas',
      'MBP-04 Cámara de estanqueidad', 'MBP-05 Boyas y sondas', 'MBP-06 Cuadro de control',
      'MBP-07 Conmutación de redes', 'MBP-08 Informe', 'MBP-09 Arqueta de descarga']),
  plan('PLAN-CFM-CAT', 'CFMQ', 'Energía de tracción', 'Revisión de catenaria rígida', 'semestral', true, true,
    ['Solicitar corte y puesta a tierra', 'Inspeccionar aisladores y soportes', 'Medir altura y descentramiento',
      'Revisar desgaste del hilo de contacto', 'Retirar tierras y entregar la zona']),
];

export const checklistDesdeSeed = (id_plan: string): ItemChecklist[] =>
  planesSeed.find((p) => p.id_plan === id_plan)?.items.map((i) => ({ ...i, resultado: 'pendiente' })) ?? [];

const buscarPieza = (id: string) => piezasSeed.find((p) => p.id_pieza === id)!;
const operadorDe: Record<Operadora, string> = { CAF: 'USR-OP-CAF', ALSTOM: 'USR-OP-ALS', CFMQ: 'USR-OP-CFM' };

type FilaInforme = [number, string, TipoTrabajo, TipoObservacion, string, string, string];

// díasAtrás | id_pieza | tipo | observación | inicio | fin | texto
const filasInformes: FilaInforme[] = [
  [2, 'freno_01', 'correctivo', 'desgaste', '23:10', '01:05', 'Chirrido al frenar. Balatas con desgaste avanzado en coche M1; se ajusta holgura y se programa reemplazo.'],
  [9, 'bogie_01', 'preventivo', 'sin_novedad', '22:30', '00:45', 'Inspección de bogie: suspensión y amortiguadores dentro de tolerancia, lubricación realizada.'],
  [16, 'rueda_01', 'correctivo', 'falla', '00:15', '03:40', 'Vibración por plano en rueda. Se reperfila en torno y se verifica diámetro.'],
  [24, 'puerta_01', 'correctivo', 'falla', '23:00', '23:50', 'Puerta no cierra, alarma en HMI. Reajuste de sensor y reinicio de EDCU.'],
  [37, 'pantografo_01', 'preventivo', 'desgaste', '01:00', '02:20', 'Frotador del pantógrafo con desgaste irregular; presión de contacto ajustada.'],
  [51, 'compresor_01', 'preventivo', 'sin_novedad', '22:15', '23:30', 'Cambio de filtro y aceite del compresor. Presión estable.'],
  [66, 'freno_01', 'preventivo', 'sin_novedad', '23:20', '00:50', 'Medición de espesor de pastillas y prueba de freno de emergencia conforme.'],
  [95, 'bogie_01', 'correctivo', 'no_conformidad', '22:00', '01:30', 'Tornillería de bogie con par de apriete fuera de especificación; se corrige y marca.'],
  [128, 'rueda_01', 'preventivo', 'desgaste', '00:00', '01:35', 'Perfil de rueda cercano al límite, se recomienda reperfilado.'],
  [3, 'atp_01', 'correctivo', 'falla', '23:40', '01:10', 'Fallo sin conexión ATP en cabina. Descarga de registros y reinicio del equipo embarcado.'],
  [8, 'atp_01', 'correctivo', 'falla', '22:50', '00:20', 'Fallo ATO recurrente: freno de emergencia por extensión de tiempo. Se reemplaza antena ATO.'],
  [14, 'circuito_via_01', 'correctivo', 'falla', '00:30', '02:10', 'Ocupación intempestiva en circuito de vía de Magdalena. Se limpian conexiones y se prueba liberación.'],
  [27, 'aguja_01', 'correctivo', 'riesgo_seguridad', '23:15', '02:00', 'Aguja sin comprobación de posición en Quitumbe. Ajuste de motor y detector, validado con enclavamiento.'],
  [43, 'baliza_01', 'preventivo', 'sin_novedad', '01:10', '02:00', 'Verificación de baliza: telegrama correcto y fijación firme.'],
  [58, 'senal_01', 'correctivo', 'falla', '00:05', '00:55', 'Señal con foco apagado, reemplazo de módulo luminoso.'],
  [90, 'enclavamiento_01', 'preventivo', 'sin_novedad', '22:30', '00:30', 'Revisión de enclavamiento y respaldo de configuración, sin alarmas.'],
  [150, 'circuito_via_01', 'preventivo', 'sin_novedad', '01:00', '02:15', 'Medición de niveles de circuito de vía dentro de rango.'],
  [1, 'bomba_01', 'correctivo', 'falla', '23:30', '01:00', 'Alarma de bomba fuera de servicio en pozo de Morán Valverde. Se destraba impulsor y revisan boyas.'],
  [12, 'bomba_01', 'correctivo', 'falla', '22:40', '00:10', 'Bomba no arranca por sonda defectuosa; se reemplaza sonda de nivel.'],
  [20, 'escalera_01', 'correctivo', 'falla', '23:00', '02:30', 'Escalera mecánica detenida por pasamanos desalineado; ajuste y prueba en vacío.'],
  [33, 'catenaria_01', 'preventivo', 'sin_novedad', '00:20', '03:20', 'Revisión de catenaria con corte de energía: aisladores y soportes conformes.'],
  [47, 'subestacion_01', 'preventivo', 'desgaste', '23:45', '02:15', 'Subestación de tracción: punto caliente en borne, se reaprieta y se programa termografía.'],
  [72, 'ventilador_01', 'preventivo', 'sin_novedad', '01:20', '02:30', 'Balanceo y limpieza de ventilador de pozo.'],
  [110, 'cctv_01', 'correctivo', 'falla', '22:10', '22:55', 'Cámara sin video por fallo de comunicaciones; se cambia latiguillo de fibra.'],
  [140, 'catenaria_01', 'correctivo', 'no_conformidad', '00:00', '02:45', 'Desgaste del hilo de contacto no registrado en el plan; se levanta no conformidad.'],
];

export function generarSeed(hoy = fechaTurno()): { [C in keyof DocumentoPorColeccion]: DocumentoPorColeccion[C][] } {
  const informes: Informe[] = filasInformes.map(([dias, id_pieza, tipo, obs, inicio, fin, texto], i) => {
    const p = buscarPieza(id_pieza);
    const duracion = duracionMin(inicio, fin);
    return {
      id_informe: `INF-DEMO-${String(i + 1).padStart(3, '0')}`,
      id_actividad: `ACT-HIST-${String(i + 1).padStart(3, '0')}`,
      operadora: p.operadora,
      operador_asignado: operadorDe[p.operadora],
      id_pieza,
      nombre_pieza: p.nombre_visible,
      fecha: sumarDias(hoy, -dias),
      hora_inicio: inicio,
      hora_fin: fin,
      duracion_min: duracion,
      observaciones: texto,
      foto_evidencia_url: '',
      costo_mantenimiento: costoMantenimiento(duracion, tipo, p.operadora),
      ahorro_estimado: estimarAhorro(tipo, p.operadora, p.porcentaje_vida_util),
      riesgo_score: puntajeRiesgo(p.porcentaje_vida_util, tipo === 'correctivo' ? 1 : 0, dias),
      tipo_observacion: obs,
      tipo_trabajo: tipo,
      sistema: p.sistema,
      zona: p.zona,
    };
  });

  // Las actividades históricas respaldan los indicadores de cumplimiento.
  const historicas: Actividad[] = informes.map((inf) => ({
    id_actividad: inf.id_actividad,
    operadora: inf.operadora,
    operador_asignado: inf.operador_asignado,
    turno_horario: '22:00-06:00',
    break_horario: '02:00-02:30',
    id_pieza: inf.id_pieza,
    nombre_pieza: inf.nombre_pieza,
    descripcion: `Intervención ${inf.tipo_trabajo} en ${inf.nombre_pieza}`,
    estado: 'completada',
    fecha: inf.fecha,
    tipo_trabajo: inf.tipo_trabajo,
    prioridad: inf.tipo_trabajo === 'correctivo' ? 'alta' : 'media',
    zona: inf.zona,
    hora_inicio_plan: inf.hora_inicio,
    // plan de 90 o 120 min, para que la eficiencia no sea siempre 100 %
    hora_fin_plan: ((m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)(
      aMinutos(inf.hora_inicio) + (inf.tipo_trabajo === 'correctivo' ? 90 : 120),
    ),
  }));

  const actividadHoy = (
    n: number, id_pieza: string, descripcion: string, inicio: string, fin: string, extra: Partial<Actividad> = {},
  ): Actividad => {
    const p = buscarPieza(id_pieza);
    const op = usuariosSeed.find((u) => u.id_usuario === operadorDe[p.operadora])!;
    const planBase = planesSeed.find((x) => x.id_plan === extra.id_plan);
    return {
      id_actividad: `ACT-HOY-${String(n).padStart(2, '0')}`,
      operadora: p.operadora,
      operador_asignado: op.id_usuario,
      turno_horario: op.turno_horario,
      break_horario: op.break_horario,
      id_pieza,
      nombre_pieza: p.nombre_visible,
      descripcion,
      estado: 'pendiente',
      fecha: hoy,
      tipo_trabajo: 'preventivo',
      prioridad: p.estado_semaforo === 'rojo' ? 'alta' : 'media',
      zona: p.zona,
      hora_inicio_plan: inicio,
      hora_fin_plan: fin,
      ocupa_via: planBase?.ocupa_via ?? false,
      requiere_corte_energia: planBase?.requiere_corte_energia ?? false,
      checklist: checklistDesdeSeed(extra.id_plan ?? ''),
      firmas: [],
      ...extra,
    };
  };

  const deHoy: Actividad[] = [
    actividadHoy(1, 'freno_01', 'Reemplazo de pastillas de freno (vida útil crítica)', '22:30', '00:30', { id_plan: 'PLAN-CAF-FRENO', tipo_trabajo: 'correctivo' }),
    actividadHoy(2, 'rueda_01', 'Medición de perfil de rueda', '00:45', '01:45', { id_plan: 'PLAN-CAF-ROD' }),
    actividadHoy(3, 'circuito_via_01', 'Prueba de circuito de vía CVMA113 (requiere zona energizada)', '00:00', '01:30', { id_plan: 'PLAN-ALS-VIA', requiere_energia: true }),
    actividadHoy(4, 'aguja_01', 'Ajuste de motor de aguja AQU101', '02:15', '03:30', { ocupa_via: true }),
    // Conflicto intencional para la demo: misma zona (MA) y hora que ACT-HOY-03, con corte de energía.
    actividadHoy(5, 'subestacion_01', 'Termografía y reapriete en subestación (con corte)', '00:30', '02:00', { requiere_corte_energia: true }),
    actividadHoy(6, 'bomba_01', 'Mantenimiento de pozo de bombeo PB1-MV', '03:00', '05:00', { id_plan: 'PLAN-CFM-PB' }),
  ];

  // Planificación maestra demo por empresa (solo la ve el Administrativo; el Supervisor pide permiso).
  const planificaciones: DocumentoPlanificacion[] = OPERADORAS.map((op) => {
    const propias = deHoy.filter((a) => a.operadora === op);
    return {
      id_documento: `PLN-DEMO-${op}`,
      operadora: op,
      nombre_archivo: `Planificacion_semanal_${op}_demo.pdf`,
      formato: 'PDF',
      subido_por: 'Gabriela Mora',
      subido_en: `${sumarDias(hoy, -1)}T09:00:00.000Z`,
      total_actividades: propias.length,
      avisos: [],
      filas: propias.map((a) => ({
        id_actividad: a.id_actividad, fecha: a.fecha, descripcion: a.descripcion, hora_inicio: a.hora_inicio_plan,
        hora_fin: a.hora_fin_plan, ...(a.zona ? { zona: a.zona } : {}), ...(a.prioridad ? { prioridad: a.prioridad } : {}),
      })),
    };
  });
  const solicitudes: SolicitudPermiso[] = [{
    id_solicitud: 'SOL-DEMO-ALS',
    id_documento: 'PLN-DEMO-ALSTOM',
    nombre_documento: 'Planificacion_semanal_ALSTOM_demo.pdf',
    operadora: 'ALSTOM',
    solicitante: 'USR-SU-ALS',
    nombre_solicitante: 'Paola Cevallos',
    parte: 'Quitumbe',
    motivo: 'Coordinar el ajuste del motor de aguja con el corte de vía del PCC',
    estado: 'pendiente',
    creada_en: `${hoy}T08:30:00.000Z`,
  }];

  return {
    piezas: piezasSeed,
    actividades: [...deHoy, ...historicas],
    informes,
    usuarios: usuariosSeed,
    planes: planesSeed,
    escenarios: [],
    planificaciones,
    solicitudes,
  };
}
