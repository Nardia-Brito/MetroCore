// Vista Supervisor: planificación y monitoreo, bandeja de planificación por empresa, trazabilidad
// Entrega → Recepción → Verificación → Aprobación, cuadrilla sin señal (radio), visor 3D y Hermes.
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Box, CalendarPlus, ChartColumn, ClipboardList, Inbox, PenLine, Radio, Sparkles, TriangleAlert } from 'lucide-react';
import AppLayout, { type Seccion } from '../components/AppLayout';
import Hermes from '../components/Hermes';
import Visor3D from '../components/Visor3D';
import BandejaPlanificacion from '../components/BandejaPlanificacion';
import CuadrillaRadio from '../components/CuadrillaRadio';
import PanelKpis from '../components/PanelKpis';
import {
  BarraVida, ETIQUETA_SEMAFORO, EstadoChip, Kpi, PuntoSemaforo, Tarjeta, botonPrimario, botonSecundario, campo,
} from '../components/ui';
import { useClima, useColeccion, useEscenario } from '../hooks/useDatos';
import { AvisoEmergencia, EstacionCritica, PanelClima } from '../components/Emergencia';
import { criticidadEstaciones, estacionMasCritica, probabilidadIncidente } from '../utils/emergencia';
import { crearActividad, etapaPendiente, registrarFirma } from '../services/metroService';
import {
  ETAPAS_FLUJO, ZONAS, etiquetaRol,
  type Actividad, type EtapaFlujo, type FirmaFlujo, type Prioridad, type TipoTrabajo, type Usuario, type Zona,
} from '../types/metro';
import { desgloseCumplimiento } from '../utils/analitica';
import { masRecientePrimero } from '../utils/antecedentes';
import { detalleCumplimiento, useDetalle } from '../components/DetalleIndicador';
import { fechaTurno, ordenEnTurno } from '../utils/fechas';
import { detectarConflictos, evaluarCumplimiento, generarChecklist, validarIntervencion } from '../utils/supervision';

type SeccionSupervisor = 'plan' | 'bandeja' | 'cuadrilla' | 'visor' | 'kpis' | 'asistente';

const ROL_ETAPA: Record<EtapaFlujo, FirmaFlujo['rol_responsable']> = {
  entrega: 'mantenedor', recepcion: 'supervisor', verificacion: 'supervisor', aprobacion: 'supervisor',
};

export default function SupervisorView({ usuario, onSalir }: { usuario: Usuario; onSalir: () => void }) {
  const operadora = usuario.operadora ?? '';
  const todas = useColeccion('actividades'); // los conflictos se cruzan entre empresas
  const informes = useColeccion('informes', operadora);
  const piezas = useColeccion('piezas', operadora);
  const hoy = fechaTurno();

  const [seccion, setSeccion] = useState<SeccionSupervisor>('plan');
  const [seleccion, setSeleccion] = useState<string | null>(null);

  const propias = useMemo(() => todas.filter((a) => a.operadora === operadora), [todas, operadora]);
  const idsPropios = useMemo(() => new Set(propias.map((a) => a.id_actividad)), [propias]);
  const alertas = useMemo(
    () => detectarConflictos(todas).filter((al) => al.actividades.some((id) => idsPropios.has(id))),
    [todas, idsPropios],
  );
  const criticas = piezas.filter((p) => p.estado_semaforo === 'rojo');
  const usuarios = useColeccion('usuarios', operadora);
  const escenario = useEscenario();
  const clima = useClima(escenario);
  const probabilidad = probabilidadIncidente(clima.vigente, piezas, escenario);
  const estaciones = useMemo(
    () => criticidadEstaciones(piezas, informes, propias, clima.vigente, escenario, hoy),
    [piezas, informes, propias, clima.vigente, escenario, hoy],
  );
  const emergencia = (
    <>
      <AvisoEmergencia escenario={escenario} detalle="Revisa la estación crítica y redirige personal disponible desde Planificación." />
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.4fr]">
        <PanelClima clima={clima} probabilidad={probabilidad} escenario={escenario} usuario={usuario} piezas={piezas} />
        <EstacionCritica estacion={estacionMasCritica(estaciones, escenario)} escenario={escenario} operadora={operadora}
          usuarios={usuarios} actividades={todas} hoy={hoy} />
      </div>
    </>
  );

  const porAsignar = propias.filter((a) => a.estado === 'pendiente' && (!a.operador_asignado || a.operador_asignado === 'POR-ASIGNAR')).length;
  const porAprobar = propias.filter((a) => a.estado === 'completada' && !['entrega', null].includes(etapaPendiente(a))).length;
  // Prioridades confirmadas por Administración (incidencias o envíos desde el mapa) que siguen abiertas.
  const prioridadesAdmin = propias.filter((a) => a.origen === 'administracion' && (a.estado === 'pendiente' || a.estado === 'en_progreso'));
  const prioridadesSinAsignar = prioridadesAdmin.filter((a) => !a.operador_asignado || a.operador_asignado === 'POR-ASIGNAR');
  const avisadoPorRadio = (u: Usuario) => (escenario?.comunicados_radio ?? []).includes(u.id_usuario)
    || prioridadesAdmin.some((a) => a.operador_asignado === u.id_usuario && a.comunicados_radio?.includes(u.id_usuario));
  const necesitaRadio = (u: Usuario) => !!escenario || prioridadesAdmin.some((a) => a.operador_asignado === u.id_usuario);
  const sinSenal = usuarios.filter((u) => u.rol === 'Operador' && u.senal === 'sin_senal' && necesitaRadio(u) && !avisadoPorRadio(u)).length;
  const secciones: Seccion<SeccionSupervisor>[] = [
    { id: 'plan', etiqueta: 'Planificación', corta: 'Plan', icono: <CalendarPlus />, insignia: alertas.filter((a) => a.severidad === 'critica').length },
    { id: 'bandeja', etiqueta: 'Bandeja', icono: <Inbox />, insignia: porAsignar + porAprobar },
    { id: 'cuadrilla', etiqueta: 'Cuadrilla y radio', corta: 'Radio', icono: <Radio />, insignia: sinSenal },
    { id: 'visor', etiqueta: 'Visor 3D', corta: '3D', icono: <Box />, insignia: criticas.length },
    { id: 'kpis', etiqueta: `KPIs ${operadora}`, corta: 'KPIs', icono: <ChartColumn /> },
    { id: 'asistente', etiqueta: 'Hermes', icono: <Sparkles />, hermes: true },
  ];

  let contenido: ReactNode;
  if (seccion === 'plan') {
    contenido = (
      <>
        {emergencia}
        <Planificacion usuario={usuario} operadora={operadora} todas={todas} propias={propias} alertas={alertas} hoy={hoy}
          criticas={criticas.length} usuarios={usuarios} />
      </>
    );
  } else if (seccion === 'bandeja') {
    contenido = <BandejaPlanificacion usuario={usuario} operadora={operadora} todas={todas} usuarios={usuarios} />;
  } else if (seccion === 'kpis') {
    contenido = <PanelKpis informes={informes} actividades={propias} piezas={piezas} empresas={[operadora]} consolidado={false} />;
  } else if (seccion === 'cuadrilla') {
    contenido = <CuadrillaRadio usuarios={usuarios} actividades={propias} escenario={escenario} />;
  } else if (seccion === 'visor') {
    const pieza = piezas.find((p) => p.id_pieza === seleccion);
    const historial = pieza ? informes.filter((i) => i.id_pieza === pieza.id_pieza).sort(masRecientePrimero).slice(0, 4) : [];
    contenido = (
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Tarjeta titulo={`Visor 3D · ${operadora}`} icono={<Box className="size-5" />}>
          <Visor3D operadora={operadora} piezas={piezas} seleccion={seleccion} onSeleccion={setSeleccion} />
        </Tarjeta>
        <div className="space-y-4">
          <Tarjeta titulo={pieza ? pieza.nombre_visible : 'Selecciona una pieza'}>
            {pieza ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  <span className="font-mono">{pieza.id_pieza}</span> · {pieza.sistema}{pieza.zona ? ` · ${ZONAS[pieza.zona]}` : ''}
                </p>
                <BarraVida pieza={pieza} />
                <p className="flex items-center gap-2 text-sm"><PuntoSemaforo estado={pieza.estado_semaforo} /> {ETIQUETA_SEMAFORO[pieza.estado_semaforo]}</p>
                {pieza.estado_semaforo === 'rojo' && (
                  <p className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
                    <TriangleAlert className="size-5 shrink-0" />
                    Alerta crítica: queda {pieza.porcentaje_vida_util}% de vida útil. Programar reemplazo o intervención.
                  </p>
                )}
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Últimas intervenciones</p>
                  {historial.length === 0 && <p className="text-sm text-slate-500">Sin informes.</p>}
                  {historial.map((i) => (
                    <p key={i.id_informe} className="border-t border-slate-100 py-1.5 text-sm">
                      <span className="text-xs text-slate-500">{i.fecha} · {i.tipo_trabajo}</span><br />{i.observaciones}
                    </p>
                  ))}
                </div>
              </div>
            ) : <p className="text-sm text-slate-500">Toca una pieza en el modelo o en la lista.</p>}
          </Tarjeta>
          <Tarjeta titulo="Piezas" icono={<ClipboardList className="size-5" />}>
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {[...piezas].sort((a, b) => a.porcentaje_vida_util - b.porcentaje_vida_util).map((p) => (
                <li key={p.id_pieza}>
                  <button type="button" onClick={() => setSeleccion(p.id_pieza)}
                    className={`flex w-full items-center gap-2 px-1 py-2 text-left text-sm ${p.id_pieza === seleccion ? 'bg-marca-50 font-semibold' : 'hover:bg-white'}`}>
                    <PuntoSemaforo estado={p.estado_semaforo} />
                    <span className="flex-1 truncate">{p.nombre_visible}</span>
                    {p.estado_semaforo === 'rojo' && <TriangleAlert className="size-4 text-red-600" />}
                    <strong className="tabular-nums">{p.porcentaje_vida_util}%</strong>
                  </button>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>
      </div>
    );
  } else {
    contenido = <Hermes informes={informes} piezas={piezas} ambito={operadora} usuarios={usuarios} />;
  }

  return (
    <AppLayout usuario={usuario} secciones={secciones} activa={seccion} onCambiar={setSeccion} onSalir={onSalir}>
      {seccion !== 'plan' && <AvisoEmergencia escenario={escenario} />}
      {prioridadesSinAsignar.length > 0 && seccion !== 'bandeja' && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-marca-200 bg-marca-50 p-3">
          <TriangleAlert className="size-6 shrink-0 text-marca-700" />
          <div className="min-w-[min(14rem,100%)] flex-1 text-sm text-marca-800">
            <p className="font-bold">Administración confirmó {prioridadesSinAsignar.length} prioridad{prioridadesSinAsignar.length > 1 ? 'es' : ''} sin asignar</p>
            <p className="line-clamp-2">{prioridadesSinAsignar[0].descripcion.replace(/^Incidencia confirmada · /, '')}{prioridadesSinAsignar.length > 1 ? ' · y otras' : ''}</p>
          </div>
          <button type="button" className={`${botonPrimario} w-full sm:w-auto`} onClick={() => setSeccion('bandeja')}>Asignar ahora</button>
        </div>
      )}
      {contenido}
    </AppLayout>
  );
}

// ---------------------------------------------------------------------
// Planificación y monitoreo
// ---------------------------------------------------------------------

function Planificacion({ usuario, operadora, todas, propias, alertas, hoy, criticas, usuarios }: {
  usuario: Usuario; operadora: string; todas: Actividad[]; propias: Actividad[];
  alertas: ReturnType<typeof detectarConflictos>; hoy: string; criticas: number; usuarios: Usuario[];
}) {
  const nombreDe = (id: string) => usuarios.find((u) => u.id_usuario === id)?.nombre ?? 'sin asignar';
  const delTurno = propias.filter((a) => a.fecha === hoy && a.estado !== 'cancelada');
  const hechas = delTurno.filter((a) => a.estado === 'completada').length;
  const enCurso = delTurno.filter((a) => a.estado === 'en_progreso').length;
  const pct = delTurno.length ? Math.round((hechas / delTurno.length) * 100) : 0;
  const historico = evaluarCumplimiento(propias, hoy)[0];
  const desglose = desgloseCumplimiento(propias, hoy);
  const backlog = propias.filter((a) => a.estado === 'pendiente' && a.fecha < hoy).length;
  const [error, setError] = useState('');
  const abrir = useDetalle();
  const abrirConflictos = () => abrir({
    titulo: 'Conflictos entre trabajos', valor: alertas.length, contexto: operadora,
    grupos: [
      { titulo: 'críticos', tono: 'rojo', filas: alertas.filter((a) => a.severidad === 'critica').map((a) => ({ etiqueta: a.mensaje, detalle: a.actividades.join(' ↔ ') })), vacio: 'Sin conflictos críticos.' },
      { titulo: 'avisos', tono: 'ambar', filas: alertas.filter((a) => a.severidad !== 'critica').map((a) => ({ etiqueta: a.mensaje, detalle: a.actividades.join(' ↔ ') })), vacio: 'Sin avisos.' },
    ],
  });

  const firmar = (a: Actividad) => {
    const hechasF = (a.firmas ?? []).filter((f) => f.conforme).map((f) => f.etapa);
    const etapa = ETAPAS_FLUJO.find((e) => !hechasF.includes(e));
    if (!etapa) return;
    try {
      registrarFirma(a.id_actividad, { etapa, responsable: `${usuario.nombre} (${etiquetaRol(usuario.rol)})`, rol_responsable: ROL_ETAPA[etapa], conforme: true });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Cumplimiento del turno" valor={`${pct}%`} detalle={`${enCurso} en curso`}
          tono={pct >= 80 ? 'verde' : pct >= 50 ? 'ambar' : 'rojo'}
          onAbrir={() => abrir({ ...detalleCumplimiento('Cumplimiento del turno', delTurno, hoy, `${operadora} · turno ${hoy}`), valor: `${pct} %` })} />
        <Kpi etiqueta="Cumplimiento histórico" valor={`${desglose.porcentaje}%`}
          detalle={`${historico?.aprobadas ?? 0} aprobadas · ${historico?.noConformidades ?? 0} no conformidades`} tono="azul"
          onAbrir={() => abrir(detalleCumplimiento('Cumplimiento histórico', propias, hoy, operadora))} />
        <Kpi etiqueta="Conflictos" valor={alertas.length} detalle={`${alertas.filter((a) => a.severidad === 'critica').length} críticos`}
          tono={alertas.some((a) => a.severidad === 'critica') ? 'rojo' : alertas.length ? 'ambar' : 'verde'} onAbrir={abrirConflictos} />
        <Kpi etiqueta="Piezas ≤ 30%" valor={criticas} detalle={backlog ? `${backlog} OT atrasadas` : 'vida útil crítica'} tono={criticas ? 'rojo' : 'verde'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <Tarjeta titulo="Alertas de conflicto entre trabajos" icono={<TriangleAlert className="size-5" />}>
          {alertas.length === 0 && <p className="text-sm text-slate-500">Sin conflictos detectados.</p>}
          <ul className="space-y-2">
            {alertas.map((a) => (
              <li key={a.actividades.join() + a.mensaje}
                className={`flex gap-2 rounded-xl p-3 text-sm ${a.severidad === 'critica' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}`}>
                <TriangleAlert className="size-5 shrink-0" />
                <span><strong className="uppercase">{a.severidad}</strong> · {a.mensaje}
                  <span className="block font-mono text-[11px] opacity-70">{a.actividades.join(' ↔ ')}</span></span>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <NuevaTarea operadora={operadora} todas={todas} hoy={hoy} />
      </div>

      <Tarjeta decoracion="friso" titulo={`Trabajos del turno ${hoy}`} icono={<ClipboardList className="size-5" />}>
        {error && <p className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        {delTurno.length === 0 && <p className="text-sm text-slate-500">No hay trabajos planificados hoy.</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Horario</th><th>Trabajo</th><th>Zona</th><th>Estado</th><th>Flujo de firmas</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...delTurno].sort((a, b) => ordenEnTurno(a.hora_inicio_plan) - ordenEnTurno(b.hora_inicio_plan)).map((a) => {
                const firmadas = (a.firmas ?? []).filter((f) => f.conforme).map((f) => f.etapa);
                const siguiente = ETAPAS_FLUJO.find((e) => !firmadas.includes(e));
                return (
                  <tr key={a.id_actividad} className={a.origen === 'emergencia' || a.origen === 'administracion' ? 'bg-marca-50/60' : alertas.some((al) => al.actividades.includes(a.id_actividad)) ? 'bg-amber-50/50' : ''}>
                    <td className="py-2 tabular-nums">{a.hora_inicio_plan}–{a.hora_fin_plan}</td>
                    <td>
                      <p className="font-medium">
                        {(a.origen === 'emergencia' || a.origen === 'administracion') && (
                          <span className="mr-1.5 rounded bg-marca-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                            {a.origen === 'emergencia' ? 'Emergencia' : 'Prioridad Admin'}
                          </span>
                        )}
                        {a.descripcion}
                      </p>
                      <p className="text-xs text-slate-500">{a.nombre_pieza} · {nombreDe(a.operador_asignado)}</p>
                    </td>
                    <td className="text-xs">{a.zona ? ZONAS[a.zona] : '—'}</td>
                    <td><EstadoChip estado={a.estado} /></td>
                    <td>
                      <div className="flex items-center gap-1">
                        {ETAPAS_FLUJO.map((e) => (
                          <span key={e} title={e} className={`size-2.5 rounded-full ${firmadas.includes(e) ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                        ))}
                        {a.estado === 'completada' && siguiente && siguiente !== 'entrega' && (
                          <button type="button" onClick={() => firmar(a)} className="ml-2 flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50">
                            <PenLine className="size-3.5" /> {siguiente}
                          </button>
                        )}
                        {a.estado === 'completada' && siguiente === 'entrega' && <span className="ml-2 text-xs text-slate-500">sin entrega registrada</span>}
                        {!siguiente && <span className="ml-2 text-xs font-semibold text-emerald-700">aprobado</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  );
}

function NuevaTarea({ operadora, todas, hoy }: { operadora: string; todas: Actividad[]; hoy: string }) {
  const piezas = useColeccion('piezas', operadora);
  const usuarios = useColeccion('usuarios', operadora);
  const planes = useColeccion('planes', operadora);
  const operadores = usuarios.filter((u) => u.rol === 'Operador');

  const vacio = {
    id_pieza: '', operador_asignado: '', descripcion: '', fecha: hoy, hora_inicio_plan: '23:00', hora_fin_plan: '01:00',
    turno_horario: '22:00-06:00', break_horario: '02:00-02:30', zona: '' as Zona | '', tipo_trabajo: 'preventivo' as TipoTrabajo,
    prioridad: 'media' as Prioridad, id_plan: '', ocupa_via: false, requiere_corte_energia: false, requiere_energia: false,
  };
  const [f, setF] = useState(vacio);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [conflictos, setConflictos] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [ok, setOk] = useState('');

  const set = <K extends keyof typeof vacio>(k: K, v: (typeof vacio)[K]) => { setF((x) => ({ ...x, [k]: v })); setOk(''); setConfirmar(false); };
  const operadorElegido = operadores.find((u) => u.id_usuario === f.operador_asignado);

  const elegirPieza = (id: string) => {
    const p = piezas.find((x) => x.id_pieza === id);
    const plan = planes.find((x) => p && x.sistema === p.sistema);
    setF((x) => ({
      ...x, id_pieza: id, zona: p?.zona ?? x.zona, id_plan: plan?.id_plan ?? x.id_plan,
      ocupa_via: plan?.ocupa_via ?? x.ocupa_via, requiere_corte_energia: plan?.requiere_corte_energia ?? x.requiere_corte_energia,
      prioridad: p?.estado_semaforo === 'rojo' ? 'alta' : x.prioridad,
    }));
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const pieza = piezas.find((p) => p.id_pieza === f.id_pieza);
    const plan = planes.find((p) => p.id_plan === f.id_plan);
    const op = operadorElegido;
    const datos: Omit<Actividad, 'id_actividad' | 'estado'> = {
      operadora,
      operador_asignado: f.operador_asignado || (operadores.length ? '' : 'POR-ASIGNAR'),
      turno_horario: op?.turno_horario ?? f.turno_horario,
      break_horario: op?.break_horario ?? f.break_horario,
      id_pieza: f.id_pieza,
      nombre_pieza: pieza?.nombre_visible ?? f.id_pieza,
      descripcion: f.descripcion.trim(),
      fecha: f.fecha,
      tipo_trabajo: f.tipo_trabajo,
      prioridad: f.prioridad,
      zona: f.zona || undefined,
      hora_inicio_plan: f.hora_inicio_plan,
      hora_fin_plan: f.hora_fin_plan,
      ocupa_via: f.ocupa_via,
      requiere_corte_energia: f.requiere_corte_energia,
      requiere_energia: f.requiere_energia,
      id_plan: plan?.id_plan,
      checklist: plan ? generarChecklist(plan) : undefined,
      firmas: [],
    };
    const errores = validarIntervencion(datos);
    setAvisos(errores);
    if (errores.length) return;

    const candidato: Actividad = { ...datos, id_actividad: 'NUEVA', estado: 'pendiente' };
    const choques = detectarConflictos([...todas, candidato]).filter((a) => a.actividades.includes('NUEVA'));
    setConflictos(choques.map((c) => `${c.severidad === 'critica' ? 'CRÍTICO' : 'Aviso'}: ${c.mensaje}`));
    if (choques.length && !confirmar) {
      setConfirmar(true);
      return;
    }
    const creada = crearActividad(datos);
    setOk(`Tarea ${creada.id_actividad} asignada${op ? ` a ${op.nombre}` : ''}.`);
    setF({ ...vacio });
    setConflictos([]);
    setConfirmar(false);
  };

  return (
    <Tarjeta titulo="Crear y asignar tarea" icono={<CalendarPlus className="size-5" />}>
      <form onSubmit={enviar} className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-slate-500 sm:col-span-2">Pieza / equipo
          <select className={`${campo} mt-1`} value={f.id_pieza} onChange={(e) => elegirPieza(e.target.value)}>
            <option value="">Selecciona…</option>
            {piezas.map((p) => <option key={p.id_pieza} value={p.id_pieza}>{p.nombre_visible} · {p.porcentaje_vida_util}%</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500 sm:col-span-2">Descripción
          <input className={`${campo} mt-1`} value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} placeholder="Qué se debe hacer" />
        </label>
        <label className="text-xs text-slate-500">Operador o mantenedor
          <select className={`${campo} mt-1`} value={f.operador_asignado} onChange={(e) => set('operador_asignado', e.target.value)}>
            <option value="">{operadores.length ? 'Selecciona…' : 'Sin Operadores o mantenedores (queda por asignar)'}</option>
            {operadores.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Fecha del turno
          <input type="date" className={`${campo} mt-1`} value={f.fecha} onChange={(e) => set('fecha', e.target.value)} />
        </label>
        <label className="text-xs text-slate-500">Hora inicio
          <input type="time" className={`${campo} mt-1`} value={f.hora_inicio_plan} onChange={(e) => set('hora_inicio_plan', e.target.value)} />
        </label>
        <label className="text-xs text-slate-500">Hora fin
          <input type="time" className={`${campo} mt-1`} value={f.hora_fin_plan} onChange={(e) => set('hora_fin_plan', e.target.value)} />
        </label>
        <label className="text-xs text-slate-500">Turno
          <input className={`${campo} mt-1`} value={operadorElegido?.turno_horario ?? f.turno_horario} disabled={!!operadorElegido}
            onChange={(e) => set('turno_horario', e.target.value)} placeholder="22:00-06:00" />
        </label>
        <label className="text-xs text-slate-500">Break
          <input className={`${campo} mt-1`} value={operadorElegido?.break_horario ?? f.break_horario} disabled={!!operadorElegido}
            onChange={(e) => set('break_horario', e.target.value)} placeholder="02:00-02:30" />
        </label>
        <label className="text-xs text-slate-500">Zona
          <select className={`${campo} mt-1`} value={f.zona} onChange={(e) => set('zona', e.target.value as Zona | '')}>
            <option value="">Selecciona…</option>
            {(Object.entries(ZONAS) as [Zona, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Plan (genera el checklist)
          <select className={`${campo} mt-1`} value={f.id_plan} onChange={(e) => set('id_plan', e.target.value)}>
            <option value="">Checklist genérico</option>
            {planes.map((p) => <option key={p.id_plan} value={p.id_plan}>{p.nombre}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Tipo
          <select className={`${campo} mt-1`} value={f.tipo_trabajo} onChange={(e) => set('tipo_trabajo', e.target.value as TipoTrabajo)}>
            <option value="preventivo">Preventivo</option><option value="correctivo">Correctivo</option>
          </select>
        </label>
        <label className="text-xs text-slate-500">Prioridad
          <select className={`${campo} mt-1`} value={f.prioridad} onChange={(e) => set('prioridad', e.target.value as Prioridad)}>
            <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
          </select>
        </label>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm sm:col-span-2">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.ocupa_via} onChange={(e) => set('ocupa_via', e.target.checked)} /> Ocupa vía</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.requiere_corte_energia} onChange={(e) => set('requiere_corte_energia', e.target.checked)} /> Corte de energía</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.requiere_energia} onChange={(e) => set('requiere_energia', e.target.checked)} /> Requiere zona energizada</label>
        </fieldset>

        {avisos.length > 0 && (
          <ul className="space-y-0.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 sm:col-span-2">
            {avisos.map((a) => <li key={a}>• {a}</li>)}
          </ul>
        )}
        {conflictos.length > 0 && (
          <div className="rounded-xl bg-red-50 p-3 text-xs text-red-800 sm:col-span-2">
            {conflictos.map((c) => <p key={c}>• {c}</p>)}
            {confirmar && <p className="mt-1 font-semibold">Revisa el horario o pulsa de nuevo para asignar de todos modos.</p>}
          </div>
        )}
        {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 sm:col-span-2">{ok}</p>}
        <div className="flex gap-2 sm:col-span-2">
          <button type="button" className={botonSecundario} onClick={() => { setF({ ...vacio }); setAvisos([]); setConflictos([]); }}>Limpiar</button>
          <button type="submit" className={`${botonPrimario} flex-1`}>
            {confirmar ? 'Asignar a pesar del conflicto' : 'Validar y asignar'}
          </button>
        </div>
      </form>
    </Tarjeta>
  );
}
