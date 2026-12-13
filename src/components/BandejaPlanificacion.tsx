// Bandeja del Supervisor:
//  1) Tareas por asignar: llegan ya «masticadas» desde la planificación maestra que publica el Administrativo
//     (PDF, Excel, CSV o JSON). El Supervisor no abre el documento crudo: evalúa conflictos y elige al
//     Operador o mantenedor (con edición rápida y detección de conflictos al asignar).
//  2) Trabajos por aprobar: Entrega (operador) → Recepción → Verificación → Aprobación (supervisor).
//  3) Acceso restringido a la planificación maestra: el Supervisor solicita permiso por partes.
// CargaDocumento (exportado) solo lo usa el Administrativo.
import { useMemo, useRef, useState } from 'react';
import {
  CalendarClock, CheckCircle2, Download, FileText, FileUp, Inbox, PenLine, Save, Send, Stamp, TriangleAlert, UserPlus, X,
} from 'lucide-react';
import {
  ETAPAS_FLUJO, ZONAS, etiquetaRol, type Actividad, type EtapaFlujo, type Usuario, type Zona,
} from '../types/metro';
import {
  LIMITE_ORIGINAL_BYTES, actualizarActividad, asignarOperador, etapaPendiente, obtener, publicarPlanificacion, registrarFirma,
} from '../services/metroService';
import { AccesoPlanificacion } from './Planificaciones';
import {
  PLANTILLA_PLANIFICACION_CSV, clasificarPlanificacion, leerDocumentoPlan, type ResultadoPlanificacion,
} from '../utils/planificacion';
import { detectarConflictos } from '../utils/supervision';
import { descargarTexto } from '../utils/importador';
import { fechaTurno, ordenEnTurno } from '../utils/fechas';
import { agruparBandejaSemanal, VENTANA_APROBADOS_DIAS, type FilaInforme } from '../utils/bandeja';
import { useColeccion } from '../hooks/useDatos';
import { useDetalle } from './DetalleIndicador';
import { EstadoChip, Tarjeta, botonPrimario, botonSecundario, campo, colorOperadora, colorTextoOperadora } from './ui';

const SIN_PERSONA = new Set(['', 'POR-ASIGNAR']);
const ETAPA: Record<EtapaFlujo, string> = { entrega: 'Entrega', recepcion: 'Recepción', verificacion: 'Verificación', aprobacion: 'Aprobación' };

/** Avisos que quedan tras la edición rápida (solo los que siguen vigentes). */
function avisosVigentes(a: Actividad): string[] {
  const avisos: string[] = [];
  if (!a.hora_inicio_plan || !a.hora_fin_plan) avisos.push('Falta hora de inicio o fin');
  if (a.hora_inicio_plan && a.hora_inicio_plan === a.hora_fin_plan) avisos.push('Hora de inicio y fin iguales');
  if (!a.zona) avisos.push('Sin estación/zona identificable');
  if (a.descripcion.trim().length < 8) avisos.push('Descripción muy corta');
  return avisos;
}

export default function BandejaPlanificacion({ usuario, operadora, todas, usuarios }: {
  usuario: Usuario; operadora: string; todas: Actividad[]; usuarios: Usuario[];
}) {
  const operadores = usuarios.filter((u) => u.rol === 'Operador');
  const porAsignar = useMemo(() => todas
    .filter((a) => a.operadora === operadora && a.estado === 'pendiente' && SIN_PERSONA.has(a.operador_asignado))
    .sort((a, b) => Number(b.prioridad === 'alta') - Number(a.prioridad === 'alta') || a.fecha.localeCompare(b.fecha)
      || ordenEnTurno(a.hora_inicio_plan) - ordenEnTurno(b.hora_inicio_plan)), [todas, operadora]);
  const hoy = fechaTurno();
  const bandeja = useMemo(
    () => agruparBandejaSemanal(todas.filter((a) => a.operadora === operadora), hoy, etapaPendiente),
    [todas, operadora, hoy],
  );
  const informes = useColeccion('informes', operadora);
  const abrir = useDetalle();
  const informeDe = (a: Actividad) => informes.find((i) => i.id_actividad === a.id_actividad);
  const abrirInforme = (a: Actividad) => {
    const inf = informeDe(a);
    abrir({ titulo: a.descripcion, contexto: `${a.fecha} · ${a.nombre_pieza}`, informe: inf,
      grupos: [{ titulo: 'trabajo', tono: 'azul', actividades: [a] }] });
  };
  const nombre = (id: string) => usuarios.find((u) => u.id_usuario === id)?.nombre ?? id;
  const fila = ({ a, etapa, atrasado }: FilaInforme) => (
    <FilaAprobacion key={a.id_actividad} actividad={a} etapa={etapa!} usuario={usuario} atrasado={atrasado}
      operador={nombre(a.operador_asignado)} onVer={() => abrirInforme(a)} />
  );
  const fmt = (f: string) => new Date(`${f}T12:00`).toLocaleDateString('es-EC', { day: 'numeric', month: 'short' });

  return (
    <div className="space-y-4">
      <Tarjeta titulo={`Tareas por asignar · ${porAsignar.length}`} icono={<Inbox className="size-5" />}>
        <p className="mb-2 text-xs text-slate-500">
          Llegan estructuradas desde la planificación maestra de {operadora} que publica Administración: revisa los avisos,
          corrige si hace falta y asigna cada tarea a un Operador o mantenedor.
        </p>
        {porAsignar.length === 0 && <p className="text-sm text-slate-500">La bandeja está vacía. Espera la planificación de {operadora} o las prioridades de Administración.</p>}
        <ul className="space-y-3">
          {porAsignar.map((a) => <FilaBandeja key={a.id_actividad} actividad={a} operadores={operadores} todas={todas} />)}
        </ul>
      </Tarjeta>
      <Tarjeta decoracion="friso" titulo="Informes por aprobar" icono={<Stamp className="size-5" />}
        accion={<span className="rounded-full bg-acento-50 px-3 py-1 text-xs font-semibold text-acento-700">Semana {fmt(bandeja.semana.desde)} – {fmt(bandeja.semana.hasta)}</span>}>
        <p className={`mb-3 rounded-xl px-3 py-2 text-sm font-semibold ${bandeja.estaSemana.length ? 'bg-marca-50 text-marca-800' : 'bg-emerald-50 text-emerald-800'}`}>
          {bandeja.estaSemana.length
            ? `Faltan ${bandeja.estaSemana.length} por aprobar esta semana`
            : 'Al día: no falta ningún informe de esta semana'}
          {bandeja.atrasados.length > 0 && <span className="ml-2 font-normal text-red-700">· {bandeja.atrasados.length} atrasados de semanas anteriores</span>}
        </p>
        <p className="mb-2 text-xs text-slate-500">
          Secuencia: <strong>Entrega</strong> (Operador o mantenedor) → <strong>Recepción</strong> → <strong>Verificación</strong> →
          {' '}<strong>Aprobación</strong> (Supervisor). No se puede saltar etapas.
        </p>
        {bandeja.atrasados.length > 0 && (
          <>
            <h4 className="mt-3 flex items-center gap-1.5 text-xs font-bold uppercase text-red-700"><CalendarClock className="size-4" /> Atrasados · semanas anteriores</h4>
            <ul className="divide-y divide-slate-100">{bandeja.atrasados.map(fila)}</ul>
          </>
        )}
        <h4 className="mt-3 text-xs font-bold uppercase text-slate-500">Esta semana</h4>
        {bandeja.estaSemana.length === 0 && <p className="py-2 text-sm text-slate-500">No hay informes de esta semana esperando tu revisión.</p>}
        <ul className="divide-y divide-slate-100">{bandeja.estaSemana.map(fila)}</ul>
      </Tarjeta>
      <Tarjeta titulo={`Informes aprobados · últimos ${VENTANA_APROBADOS_DIAS} días`} icono={<CheckCircle2 className="size-5" />}>
        <p className="mb-2 text-xs text-slate-500">
          Pasados {VENTANA_APROBADOS_DIAS} días salen de esta lista, pero siguen en el historial, en los antecedentes de cada pieza y en Hermes.
        </p>
        {bandeja.aprobados.length === 0 && <p className="text-sm text-slate-500">Aún no apruebas informes en los últimos {VENTANA_APROBADOS_DIAS} días.</p>}
        <ul className="divide-y divide-slate-100">
          {bandeja.aprobados.map(({ a, aprobado_en }) => (
            <li key={a.id_actividad} className="flex flex-wrap items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{a.descripcion}</p>
                <p className="text-xs text-slate-500">
                  {a.fecha} · {a.nombre_pieza} · {nombre(a.operador_asignado)}
                  {aprobado_en && <> · aprobado {new Date(aprobado_en).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })}</>}
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">aprobado</span>
              <button type="button" className={`${botonSecundario} min-h-10 px-3 py-1.5 text-xs`} onClick={() => abrirInforme(a)}>
                <FileText className="size-4" /> Ver informe
              </button>
            </li>
          ))}
        </ul>
      </Tarjeta>
      <AccesoPlanificacion usuario={usuario} />
    </div>
  );
}

// ---------------------------------------------------------------------

const leerBase64 = (archivo: File) => new Promise<string>((ok, fallo) => {
  const lector = new FileReader();
  lector.onload = () => ok(String(lector.result));
  lector.onerror = () => fallo(lector.error);
  lector.readAsDataURL(archivo);
});

/**
 * Solo Administrativo: sube la planificación maestra de CAF, ALSTOM o CFMQ. Se valida, se omite SIR/recaudo,
 * se guarda la ficha por empresa y sus filas pasan a «Tareas por asignar» del Supervisor correspondiente.
 */
export function CargaDocumento({ usuario }: { usuario: Usuario }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [cargando, setCargando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [vista, setVista] = useState<ResultadoPlanificacion | null>(null);
  const [original, setOriginal] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [editando, setEditando] = useState<string | null>(null);

  if (usuario.rol !== 'Administrativo') return null;

  // Revisión previa: el Administrativo puede quitar o corregir filas antes de publicar.
  const conActividades = (v: ResultadoPlanificacion, actividades: Actividad[]): ResultadoPlanificacion => ({
    ...v, actividades,
    porOperadora: actividades.reduce<Record<string, number>>((m, a) => ({ ...m, [a.operadora]: (m[a.operadora] ?? 0) + 1 }), {}),
  });
  const quitar = (id: string) => vista && setVista(conActividades(vista, vista.actividades.filter((a) => a.id_actividad !== id)));
  const editar = (id: string, cambios: Partial<Actividad>) => vista && setVista(conActividades(vista, vista.actividades.map((a) => {
    if (a.id_actividad !== id) return a;
    const nueva = { ...a, ...cambios };
    return { ...nueva, avisos_importacion: avisosVigentes(nueva) };
  })));

  const procesar = async (archivo: File | undefined) => {
    if (!archivo) return;
    setCargando(true);
    setError('');
    setOk('');
    setVista(null);
    try {
      const { formato, filas } = await leerDocumentoPlan(archivo);
      setVista(clasificarPlanificacion(filas, {
        documento: archivo.name, formato, operadoraDestino: null, piezas: obtener('piezas'), planes: obtener('planes'),
      }));
      setOriginal(archivo.size <= LIMITE_ORIGINAL_BYTES ? await leerBase64(archivo) : undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
      if (entrada.current) entrada.current.value = '';
    }
  };

  const depositar = () => {
    if (!vista) return;
    try {
      const docs = publicarPlanificacion(vista, usuario, original);
      setOk(`Planificación publicada: ${docs.map((d) => `${d.operadora} ${d.total_actividades}`).join(' · ')} tareas enviadas a «Tareas por asignar» de cada Supervisor.${original ? '' : ' El original supera 600 KB: se guardó solo su contenido estructurado.'}`);
      setVista(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Tarjeta titulo="Subir planificación maestra (CAF, ALSTOM, CFMQ)" icono={<FileUp className="size-5" />}
      accion={
        <button type="button" className="flex min-h-11 items-center gap-1 text-xs font-semibold text-marca-700 hover:underline"
          onClick={() => descargarTexto('plantilla_planificacion_metrocore.csv', PLANTILLA_PLANIFICACION_CSV)}>
          <Download className="size-3.5" /> Plantilla CSV
        </button>
      }>
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); void procesar(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center ${arrastrando ? 'border-marca-600 bg-marca-50' : 'border-slate-300 bg-white'}`}>
        <FileText className="size-9 text-slate-400" />
        <p className="mt-1 text-sm font-medium">Planificación mensual o semanal de la empresa</p>
        <p className="text-xs text-slate-500">PDF (texto/tablas), Excel .xlsx, CSV o JSON · se omiten sistemas ajenos como SIR/recaudo</p>
        <button type="button" className={`${botonPrimario} mt-3`} disabled={cargando} onClick={() => entrada.current?.click()}>
          <FileUp className="size-4" /> {cargando ? 'Leyendo documento…' : 'Elegir documento'}
        </button>
        <input ref={entrada} type="file" className="sr-only" accept=".pdf,.xlsx,.xls,.csv,.json,application/pdf"
          onChange={(e) => void procesar(e.target.files?.[0])} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {ok && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{ok}</p>}
      {vista && (
        <div className="mt-3 space-y-2 rounded-xl bg-white p-3 ring-1 ring-slate-200">
          <p className="text-sm font-semibold">{vista.documento} · {vista.formato}</p>
          <p className="text-sm text-slate-600">
            {vista.filasLeidas} filas/líneas leídas → <strong>{vista.actividades.length}</strong> actividades
            {Object.entries(vista.porOperadora).map(([op, n]) => (
              <span key={op} className="ml-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: colorOperadora(op) }}>{op} {n}</span>
            ))}
            {vista.omitidas.length > 0 && <> · {vista.omitidas.length} omitidas</>}
          </p>
          {vista.avisos.map((a) => <p key={a} className="flex gap-1 text-xs text-amber-800"><TriangleAlert className="size-3.5 shrink-0" />{a}</p>)}
          {vista.omitidas.length > 0 && (
            <details className="text-xs text-slate-500">
              <summary className="cursor-pointer">Ver filas omitidas</summary>
              <ul className="mt-1 space-y-0.5">{vista.omitidas.slice(0, 30).map((o) => <li key={`${o.n}-${o.motivo}`}>Fila {o.n}: {o.motivo}</li>)}</ul>
            </details>
          )}
          <p className="text-xs text-slate-500">Revisa antes de confirmar: puedes corregir o quitar cualquier fila.</p>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto text-xs">
            {vista.actividades.map((a) => (
              <li key={a.id_actividad} className="py-1.5">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1">
                    <span className="font-semibold" style={{ color: colorTextoOperadora(a.operadora) }}>{a.operadora}</span>
                    {' · '}{a.fecha} {a.hora_inicio_plan ?? '--:--'}–{a.hora_fin_plan ?? '--:--'} · {a.descripcion}
                    {a.checklist?.length ? <span className="text-slate-400"> · checklist de {a.checklist.length} ítems</span> : null}
                    {!!a.avisos_importacion?.length && <span className="block text-amber-700">⚠ {a.avisos_importacion.join(' · ')}</span>}
                  </p>
                  <button type="button" aria-label="Editar fila" onClick={() => setEditando(editando === a.id_actividad ? null : a.id_actividad)}
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><PenLine className="size-4" /></button>
                  <button type="button" aria-label="Quitar fila" onClick={() => quitar(a.id_actividad)}
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"><X className="size-4" /></button>
                </div>
                {editando === a.id_actividad && (
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2 sm:grid-cols-4">
                    <input className={`${campo} col-span-2 sm:col-span-4`} value={a.descripcion} aria-label="Descripción"
                      onChange={(e) => editar(a.id_actividad, { descripcion: e.target.value })} />
                    <input type="date" className={campo} value={a.fecha} aria-label="Fecha" onChange={(e) => editar(a.id_actividad, { fecha: e.target.value })} />
                    <input type="time" className={campo} value={a.hora_inicio_plan ?? ''} aria-label="Hora inicio" onChange={(e) => editar(a.id_actividad, { hora_inicio_plan: e.target.value })} />
                    <input type="time" className={campo} value={a.hora_fin_plan ?? ''} aria-label="Hora fin" onChange={(e) => editar(a.id_actividad, { hora_fin_plan: e.target.value })} />
                    <select className={campo} value={a.zona ?? ''} aria-label="Zona" onChange={(e) => editar(a.id_actividad, { zona: (e.target.value || undefined) as Zona | undefined })}>
                      <option value="">Sin zona</option>
                      {(Object.entries(ZONAS) as [Zona, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" className={botonSecundario} onClick={() => setVista(null)}><X className="size-4" /> Descartar</button>
            <button type="button" className={`${botonPrimario} flex-1`} disabled={!vista.actividades.length} onClick={depositar}>
              <Send className="size-4" /> Publicar y enviar {vista.actividades.length} a los Supervisores
            </button>
          </div>
        </div>
      )}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------

function FilaBandeja({ actividad: a, operadores, todas }: { actividad: Actividad; operadores: Usuario[]; todas: Actividad[] }) {
  const [operador, setOperador] = useState('');
  const [conflictos, setConflictos] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({
    descripcion: a.descripcion, fecha: a.fecha, hora_inicio_plan: a.hora_inicio_plan ?? '', hora_fin_plan: a.hora_fin_plan ?? '',
    zona: (a.zona ?? '') as Zona | '', ocupa_via: !!a.ocupa_via, requiere_corte_energia: !!a.requiere_corte_energia, requiere_energia: !!a.requiere_energia,
  });

  const asignar = () => {
    const u = operadores.find((x) => x.id_usuario === operador);
    if (!u) return setConflictos(['Elige un Operador o mantenedor.']);
    const candidato: Actividad = { ...a, operador_asignado: u.id_usuario, turno_horario: u.turno_horario, break_horario: u.break_horario };
    const choques = detectarConflictos([...todas.filter((x) => x.id_actividad !== a.id_actividad), candidato])
      .filter((c) => c.actividades.includes(a.id_actividad))
      .map((c) => `${c.severidad === 'critica' ? 'CRÍTICO' : 'Aviso'}: ${c.mensaje}`);
    if (choques.length && !confirmar) {
      setConflictos(choques);
      setConfirmar(true);
      return;
    }
    asignarOperador(a.id_actividad, u);
  };

  const guardarEdicion = () => {
    const cambios: Partial<Actividad> = {
      descripcion: f.descripcion.trim(), fecha: f.fecha, hora_inicio_plan: f.hora_inicio_plan || undefined,
      hora_fin_plan: f.hora_fin_plan || undefined, zona: f.zona || undefined, ocupa_via: f.ocupa_via,
      requiere_corte_energia: f.requiere_corte_energia, requiere_energia: f.requiere_energia,
    };
    actualizarActividad(a.id_actividad, { ...cambios, avisos_importacion: avisosVigentes({ ...a, ...cambios }) });
    setEditando(false);
  };

  return (
    <li className={`rounded-xl border p-3 ${a.avisos_importacion?.length ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-white'}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {a.origen === 'administracion' && <span className="mr-1.5 rounded bg-acento-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Prioridad Admin</span>}
            {a.prioridad === 'alta' && a.origen !== 'administracion' && <span className="mr-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700">Alta</span>}
            {a.descripcion}
          </p>
          <p className="text-xs text-slate-500">
            {a.fecha} · {a.hora_inicio_plan ?? '--:--'}–{a.hora_fin_plan ?? '--:--'} · {a.nombre_pieza}{a.zona ? ` · ${ZONAS[a.zona]}` : ''}
            {a.documento_origen ? ` · ${a.documento_origen}` : ''}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {a.ocupa_via && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">ocupa vía</span>}
            {a.requiere_corte_energia && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">corte de energía</span>}
            {a.requiere_energia && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] text-sky-800">requiere energía</span>}
          </div>
          {!!a.avisos_importacion?.length && (
            <p className="mt-1 flex gap-1 text-xs text-amber-800"><TriangleAlert className="size-3.5 shrink-0" />{a.avisos_importacion.join(' · ')}</p>
          )}
        </div>
        <button type="button" onClick={() => setEditando((v) => !v)} aria-expanded={editando}
          className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
          <PenLine className="size-3.5" /> {editando ? 'Cerrar' : 'Editar'}
        </button>
      </div>

      {editando && (
        <div className="mt-2 grid gap-2 rounded-lg bg-white p-2 ring-1 ring-slate-200 sm:grid-cols-4">
          <label className="text-xs text-slate-500 sm:col-span-4">Descripción
            <input className={`${campo} mt-1`} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} />
          </label>
          <label className="text-xs text-slate-500">Fecha
            <input type="date" className={`${campo} mt-1`} value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </label>
          <label className="text-xs text-slate-500">Inicio
            <input type="time" className={`${campo} mt-1`} value={f.hora_inicio_plan} onChange={(e) => setF({ ...f, hora_inicio_plan: e.target.value })} />
          </label>
          <label className="text-xs text-slate-500">Fin
            <input type="time" className={`${campo} mt-1`} value={f.hora_fin_plan} onChange={(e) => setF({ ...f, hora_fin_plan: e.target.value })} />
          </label>
          <label className="text-xs text-slate-500">Estación
            <select className={`${campo} mt-1`} value={f.zona} onChange={(e) => setF({ ...f, zona: e.target.value as Zona | '' })}>
              <option value="">—</option>
              {(Object.entries(ZONAS) as [Zona, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-wrap gap-x-4 text-sm sm:col-span-4">
            <label className="flex min-h-11 items-center gap-1.5"><input type="checkbox" className="size-4" checked={f.ocupa_via} onChange={(e) => setF({ ...f, ocupa_via: e.target.checked })} /> Ocupa vía</label>
            <label className="flex min-h-11 items-center gap-1.5"><input type="checkbox" className="size-4" checked={f.requiere_corte_energia} onChange={(e) => setF({ ...f, requiere_corte_energia: e.target.checked })} /> Corte de energía</label>
            <label className="flex min-h-11 items-center gap-1.5"><input type="checkbox" className="size-4" checked={f.requiere_energia} onChange={(e) => setF({ ...f, requiere_energia: e.target.checked })} /> Requiere energía</label>
          </fieldset>
          <button type="button" className={`${botonPrimario} sm:col-span-4`} onClick={guardarEdicion}><Save className="size-4" /> Guardar corrección</button>
        </div>
      )}

      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <select className={`${campo} sm:flex-1`} value={operador} aria-label="Operador o mantenedor"
          onChange={(e) => { setOperador(e.target.value); setConflictos([]); setConfirmar(false); }}>
          <option value="">Asignar a Operador o mantenedor…</option>
          {operadores.map((u) => (
            <option key={u.id_usuario} value={u.id_usuario}>
              {u.nombre} · {u.turno_horario}{u.zona_base ? ` · base ${ZONAS[u.zona_base]}` : ''}{u.senal === 'sin_senal' ? ' · sin señal' : ''}
            </option>
          ))}
        </select>
        <button type="button" className={confirmar ? `${botonSecundario} border-red-300 text-red-700` : botonPrimario} onClick={asignar}>
          <UserPlus className="size-4" /> {confirmar ? 'Asignar pese al conflicto' : 'Asignar'}
        </button>
      </div>
      {conflictos.length > 0 && (
        <div className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-800">
          {conflictos.map((c) => <p key={c}>• {c}</p>)}
        </div>
      )}
    </li>
  );
}

function FilaAprobacion({ actividad: a, etapa, usuario, operador, atrasado, onVer }: {
  actividad: Actividad; etapa: EtapaFlujo; usuario: Usuario; operador: string; atrasado?: boolean; onVer: () => void;
}) {
  const [error, setError] = useState('');
  const firmadas = (a.firmas ?? []).filter((f) => f.conforme);
  const firmar = () => {
    try {
      registrarFirma(a.id_actividad, {
        etapa, responsable: `${usuario.nombre} (${etiquetaRol(usuario.rol)})`, rol_responsable: 'supervisor', conforme: true,
      });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {atrasado && <span className="mr-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Atrasado</span>}
            {a.descripcion}
          </p>
          <p className="text-xs text-slate-500">{a.fecha} · {a.nombre_pieza} · entregado por {operador}</p>
        </div>
        <EstadoChip estado={a.estado} />
        <button type="button" className={`${botonSecundario} min-h-10 px-3 py-1.5 text-xs`} onClick={onVer}>
          <FileText className="size-4" /> Ver informe
        </button>
        <button type="button" className={botonPrimario} onClick={firmar}>
          <CheckCircle2 className="size-4" /> Firmar {ETAPA[etapa]}
        </button>
      </div>
      <ol className="mt-2 grid grid-cols-2 gap-1 text-[11px] sm:grid-cols-4">
        {ETAPAS_FLUJO.map((e) => {
          const f = firmadas.find((x) => x.etapa === e);
          return (
            <li key={e} className={`rounded-lg px-2 py-1 ring-1 ${f ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : e === etapa ? 'bg-acento-50 text-acento-700 ring-acento-300' : 'bg-white text-slate-400 ring-slate-200'}`}>
              <strong>{ETAPA[e]}</strong>
              <span className="block truncate">{f ? `${f.responsable} · ${new Date(f.fecha_hora).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })}` : e === etapa ? 'siguiente' : 'pendiente'}</span>
            </li>
          );
        })}
      </ol>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </li>
  );
}
