// Bandeja del Administrativo: un solo lugar con todo lo que debe atender, cada ítem con su estado
// (pendiente / confirmada / rechazada) y contador:
//  1) Alertas críticas por confirmar (cascada: solo al dar el OK bajan a Supervisor y Operador o mantenedor).
//  2) Incidencias reportadas por el personal desde campo (botón «Reportar incidencia»).
//  3) Solicitudes de planificación de los Supervisores.
import { useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, CloudRain, FileLock2, Inbox, Megaphone, ShieldCheck, Siren, X } from 'lucide-react';
import { useAlertaPendiente, useColeccion, useEscenario } from '../hooks/useDatos';
import {
  descartarAlerta, resolverIncidencia, resolverSolicitud, validarAlerta,
} from '../services/metroService';
import { ETIQUETA_INCIDENCIA, ZONAS, etiquetaRol, type SolicitudPermiso, type Usuario } from '../types/metro';
import { Tarjeta, botonPrimario, botonSecundario, colorTextoOperadora } from './ui';

type Estado = 'pendiente' | 'confirmada' | 'rechazada';
const ESTILO: Record<Estado, string> = {
  pendiente: 'bg-amber-100 text-amber-800',
  confirmada: 'bg-emerald-100 text-emerald-800',
  rechazada: 'bg-slate-200 text-slate-700',
};
const estadoDe = (s: SolicitudPermiso): Estado => (s.estado === 'aprobada' ? 'confirmada' : s.estado === 'rechazada' ? 'rechazada' : 'pendiente');
const hora = (iso?: string) => (iso ? new Date(iso).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' }) : '');

function Chip({ estado }: { estado: Estado }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-bold capitalize ${ESTILO[estado]}`}>{estado}</span>;
}

function Seccion({ titulo, icono, pendientes, total, children }: { titulo: string; icono: ReactNode; pendientes: number; total: number; children: ReactNode }) {
  return (
    <Tarjeta titulo={<>{titulo} <span className="ml-1 rounded-full bg-marca-600 px-2 py-0.5 text-xs font-bold text-white">{pendientes}</span></>}
      icono={icono} accion={<span className="text-xs text-slate-500">{total} en total</span>}>
      {children}
    </Tarjeta>
  );
}

export default function BandejaAdmin({ usuario }: { usuario: Usuario }) {
  const pendiente = useAlertaPendiente();
  const activa = useEscenario();
  const solicitudes = useColeccion('solicitudes');
  const [verTodo, setVerTodo] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const incidencias = useMemo(() => solicitudes.filter((s) => s.clase === 'incidencia').sort((a, b) => b.creada_en.localeCompare(a.creada_en)), [solicitudes]);
  const permisos = useMemo(() => solicitudes.filter((s) => s.clase !== 'incidencia').sort((a, b) => b.creada_en.localeCompare(a.creada_en)), [solicitudes]);
  const filtro = (l: SolicitudPermiso[]) => (verTodo ? l : l.filter((s) => s.estado === 'pendiente'));
  const pendInc = incidencias.filter((s) => s.estado === 'pendiente').length;
  const pendPer = permisos.filter((s) => s.estado === 'pendiente').length;
  const total = (pendiente ? 1 : 0) + pendInc + pendPer;

  const ejecutar = (fn: () => string) => {
    try {
      setMensaje(fn());
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4">
      <Tarjeta decoracion="ambos" titulo="Bandeja del Administrativo" icono={<Inbox className="size-5" />}>
        <div className="grid grid-cols-3 gap-2 text-center sm:max-w-xl">
          {([['Alertas', pendiente ? 1 : 0], ['Incidencias', pendInc], ['Planificación', pendPer]] as const).map(([k, n]) => (
            <div key={k} className="rounded-xl bg-white p-2 ring-1 ring-slate-200">
              <p className={`text-2xl font-bold tabular-nums ${n ? 'text-marca-600' : 'text-slate-400'}`}>{n}</p>
              <p className="text-xs text-slate-500">{k} por atender</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-600">
          {total ? `Tienes ${total} pendiente(s). Nada baja a Supervisores ni a Operadores o mantenedores hasta que lo confirmes.` : 'Todo atendido.'}
        </p>
        <div className="mt-2 flex gap-1" role="group" aria-label="Filtro de la bandeja">
          {([['Pendientes', false], ['Todo el historial', true]] as const).map(([t, v]) => (
            <button key={t} type="button" onClick={() => setVerTodo(v)} aria-pressed={verTodo === v}
              className={`min-h-9 rounded-full px-3 text-xs font-semibold ${verTodo === v ? 'bg-marca-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{t}</button>
          ))}
        </div>
      </Tarjeta>

      {mensaje && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{mensaje}</p>}

      <Seccion titulo="Alertas críticas por confirmar" icono={<Siren className="size-5" />} pendientes={pendiente ? 1 : 0} total={(pendiente ? 1 : 0) + (activa ? 1 : 0)}>
        {!pendiente && !activa && <p className="text-sm text-slate-500">Sin alertas. Se simulan desde «Mapa de la línea» o llegan de sensores y reportes ciudadanos.</p>}
        {pendiente && (
          <article className="rounded-xl border-2 border-marca-600 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 font-bold">{pendiente.titulo}</p><Chip estado="pendiente" />
            </div>
            <p className="text-sm text-slate-600">Estación crítica {ZONAS[pendiente.zona_critica]} · severidad {pendiente.severidad}/3 · reportada por {pendiente.iniciado_por} · {hora(pendiente.iniciado)}</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <button type="button" className={botonPrimario} onClick={() => ejecutar(() => {
                const { tareas } = validarAlerta(usuario);
                return `Alerta confirmada: bajó a los Supervisores y a la cuadrilla. ${tareas.length} tarea(s) prioritaria(s) creadas.`;
              })}>
                <CheckCircle2 className="size-4" /> Confirmar (OK) y difundir
              </button>
              <button type="button" className={botonSecundario} onClick={() => ejecutar(() => { descartarAlerta(); return 'Alerta rechazada: no se difundió.'; })}>
                <X className="size-4" /> Rechazar (falsa alarma)
              </button>
            </div>
          </article>
        )}
        {activa && verTodo && (
          <article className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2"><p className="flex-1 font-semibold">{activa.titulo}</p><Chip estado="confirmada" /></div>
            <p className="text-xs text-slate-500">Confirmada por {activa.validado_por ?? '—'} · {hora(activa.validado_en)}</p>
          </article>
        )}
        {activa && !verTodo && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700"><ShieldCheck className="size-4" /> Emergencia activa confirmada: {activa.titulo}.</p>
        )}
      </Seccion>

      <Seccion titulo="Incidencias reportadas por el personal" icono={<Megaphone className="size-5" />} pendientes={pendInc} total={incidencias.length}>
        {!filtro(incidencias).length && <p className="text-sm text-slate-500">{verTodo ? 'Aún no hay incidencias reportadas.' : 'Sin incidencias pendientes.'}</p>}
        <ul className="space-y-2">
          {filtro(incidencias).map((s) => (
            <li key={s.id_solicitud} className={`rounded-xl border p-3 ${s.estado === 'pendiente' ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
              <div className="flex flex-wrap items-start gap-3">
                {s.foto_base64 && <img src={s.foto_base64} alt="Foto de la incidencia" className="size-20 shrink-0 rounded-lg object-cover" />}
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <CloudRain className="size-4 text-marca-600" />
                    {ETIQUETA_INCIDENCIA[s.tipo_incidencia ?? 'otro']} · {s.zona ? ZONAS[s.zona] : s.parte}
                    <Chip estado={estadoDe(s)} />
                  </p>
                  <p className="mt-0.5 text-sm text-slate-700">{s.motivo}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {s.nombre_solicitante} · {s.rol_solicitante ? etiquetaRol(s.rol_solicitante) : ''}
                    {s.operadora && <> · <strong style={{ color: colorTextoOperadora(s.operadora) }}>{s.operadora}</strong></>} · {hora(s.creada_en)}
                    {s.resuelta_por && ` · ${estadoDe(s)} por ${s.resuelta_por} ${hora(s.resuelta_en)}`}
                    {!!s.id_actividad_generada?.length && ` · ${s.id_actividad_generada.length} tarea(s) enviadas a Supervisión`}
                  </p>
                </div>
              </div>
              {s.estado === 'pendiente' && (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <button type="button" className={botonPrimario} onClick={() => ejecutar(() => {
                    const t = resolverIncidencia(s.id_solicitud, true, usuario);
                    return `Incidencia confirmada: ${t.length} tarea(s) prioritaria(s) en «Tareas por asignar» del Supervisor (${t.map((x) => x.operadora).join(', ')}).`;
                  })}>
                    <CheckCircle2 className="size-4" /> Confirmar y enviar a Supervisión
                  </button>
                  <button type="button" className={botonSecundario} onClick={() => ejecutar(() => { resolverIncidencia(s.id_solicitud, false, usuario); return 'Incidencia rechazada.'; })}>
                    <X className="size-4" /> Rechazar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion titulo="Solicitudes de planificación" icono={<FileLock2 className="size-5" />} pendientes={pendPer} total={permisos.length}>
        {!filtro(permisos).length && <p className="text-sm text-slate-500">{verTodo ? 'Aún no hay solicitudes.' : 'Sin solicitudes pendientes.'}</p>}
        <ul className="divide-y divide-slate-100">
          {filtro(permisos).map((s) => (
            <li key={s.id_solicitud} className="flex flex-wrap items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-sm font-semibold">{s.nombre_documento} · parte «{s.parte || 'todo'}»</p>
                <p className="text-xs text-slate-500">{s.nombre_solicitante} ({s.operadora}) · {s.motivo} · {hora(s.creada_en)}</p>
              </div>
              <Chip estado={estadoDe(s)} />
              {s.estado === 'pendiente' && (
                <>
                  <button type="button" className={`${botonPrimario} min-h-10 py-1.5`} onClick={() => ejecutar(() => { resolverSolicitud(s.id_solicitud, true, usuario); return 'Solicitud aprobada.'; })}>Aprobar</button>
                  <button type="button" className={`${botonSecundario} min-h-10 py-1.5`} onClick={() => ejecutar(() => { resolverSolicitud(s.id_solicitud, false, usuario); return 'Solicitud rechazada.'; })}>Rechazar</button>
                </>
              )}
            </li>
          ))}
        </ul>
      </Seccion>
    </div>
  );
}

/** Pendientes de la bandeja (para la insignia del menú). */
export function useTotalBandejaAdmin(): number {
  const pendiente = useAlertaPendiente();
  const solicitudes = useColeccion('solicitudes');
  return (pendiente ? 1 : 0) + solicitudes.filter((s) => s.estado === 'pendiente').length;
}
