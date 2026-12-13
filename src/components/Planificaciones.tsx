// Gobernanza de las planificaciones maestras:
//  · Administrativo: sube, consulta y archiva los documentos de CAF, ALSTOM y CFMQ (desde cualquier dispositivo)
//    y aprueba o rechaza las solicitudes de acceso de los Supervisores.
//  · Supervisor: no ve el documento maestro por defecto; pide permiso para revisar una parte (palabra clave,
//    fecha, estación…) y, si se aprueba, ve solo esas filas.
//  · Operador o mantenedor: sin acceso (trabaja con las tareas que le asigna su Supervisor).
import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, CheckCircle2, Download, FileLock2, KeyRound, Send, X } from 'lucide-react';
import { useColeccion } from '../hooks/useDatos';
import {
  archivarPlanificacion, filasLiberadas, listarOperadoras, resolverSolicitud, solicitarPermiso,
} from '../services/metroService';
import { ZONAS, type DocumentoPlanificacion, type EstadoSolicitud, type Usuario } from '../types/metro';
import { Tarjeta, botonPrimario, botonSecundario, campo, colorOperadora } from './ui';
import { CargaDocumento } from './BandejaPlanificacion';

const fechaCorta = (iso?: string) => (iso ? new Date(iso).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' }) : '');

const ESTILO_SOLICITUD: Record<EstadoSolicitud, string> = {
  pendiente: 'bg-acento-100 text-acento-700',
  aprobada: 'bg-emerald-100 text-emerald-800',
  rechazada: 'bg-rose-100 text-rose-700',
};

function ChipEstado({ estado }: { estado: EstadoSolicitud }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ESTILO_SOLICITUD[estado]}`}>{estado}</span>;
}

function TablaFilas({ filas }: { filas: DocumentoPlanificacion['filas'] }) {
  if (!filas.length) return <p className="text-sm text-slate-500">Ninguna fila coincide con la parte autorizada.</p>;
  return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full min-w-[520px] text-xs">
        <thead className="sticky top-0 bg-panel text-left uppercase text-slate-500">
          <tr><th className="py-1">Fecha</th><th>Horario</th><th>Trabajo</th><th>Estación</th><th>Prioridad</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filas.map((f) => (
            <tr key={f.id_actividad}>
              <td className="py-1 tabular-nums">{f.fecha}</td>
              <td className="tabular-nums">{f.hora_inicio ?? '--:--'}–{f.hora_fin ?? '--:--'}</td>
              <td>{f.descripcion}</td>
              <td>{f.zona ? ZONAS[f.zona] : '—'}</td>
              <td className="capitalize">{f.prioridad ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------
// Administrativo
// ---------------------------------------------------------------------

export function PlanificacionesAdmin({ usuario }: { usuario: Usuario }) {
  const documentos = useColeccion('planificaciones');
  // Las incidencias de campo comparten la colección: aquí solo cuentan los permisos de planificación.
  const solicitudes = useColeccion('solicitudes').filter((s) => s.clase !== 'incidencia');
  const [empresa, setEmpresa] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const [verArchivados, setVerArchivados] = useState(false);
  const [error, setError] = useState('');

  if (usuario.rol !== 'Administrativo') return null;

  const lista = documentos
    .filter((d) => (!empresa || d.operadora === empresa) && !!d.archivado === verArchivados)
    .sort((a, b) => b.subido_en.localeCompare(a.subido_en));
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente').sort((a, b) => a.creada_en.localeCompare(b.creada_en));
  const resueltas = solicitudes.filter((s) => s.estado !== 'pendiente').sort((a, b) => (b.resuelta_en ?? '').localeCompare(a.resuelta_en ?? '')).slice(0, 8);

  const resolver = (id: string, aprobar: boolean) => {
    try { resolverSolicitud(id, aprobar, usuario); setError(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div className="space-y-4">
      <Tarjeta titulo={`Solicitudes de acceso de Supervisores · ${pendientes.length} pendiente(s)`} icono={<KeyRound className="size-5" />}>
        {error && <p role="alert" className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        {!pendientes.length && <p className="text-sm text-slate-500">No hay solicitudes pendientes.</p>}
        <ul className="space-y-2">
          {pendientes.map((s) => (
            <li key={s.id_solicitud} className="rounded-xl bg-white p-3 ring-1 ring-acento-200">
              <p className="text-sm font-semibold">
                <span className="mr-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: colorOperadora(s.operadora) }}>{s.operadora}</span>
                {s.nombre_solicitante} pide revisar «{s.parte || 'todo el documento'}»
              </p>
              <p className="text-xs text-slate-500">{s.nombre_documento} · {fechaCorta(s.creada_en)}</p>
              <p className="mt-1 text-sm text-slate-700">Motivo: {s.motivo}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className={botonPrimario} onClick={() => resolver(s.id_solicitud, true)}>
                  <CheckCircle2 className="size-4" /> Aprobar
                </button>
                <button type="button" className={botonSecundario} onClick={() => resolver(s.id_solicitud, false)}>
                  <X className="size-4" /> Rechazar
                </button>
              </div>
            </li>
          ))}
        </ul>
        {resueltas.length > 0 && (
          <details className="mt-3 text-xs text-slate-500">
            <summary className="cursor-pointer font-medium">Historial reciente</summary>
            <ul className="mt-1 space-y-1">
              {resueltas.map((s) => (
                <li key={s.id_solicitud} className="flex flex-wrap items-center gap-1.5">
                  <ChipEstado estado={s.estado} /> {s.operadora} · {s.nombre_solicitante} · «{s.parte || 'todo'}» · {s.resuelta_por} {fechaCorta(s.resuelta_en)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Tarjeta>

      <CargaDocumento usuario={usuario} />

      <Tarjeta titulo="Planificaciones maestras" icono={<FileLock2 className="size-5" />}
        accion={
          <button type="button" className="text-xs font-semibold text-marca-700 hover:underline" onClick={() => setVerArchivados((v) => !v)}>
            {verArchivados ? 'Ver vigentes' : 'Ver archivadas'}
          </button>
        }>
        <p className="mb-2 text-xs text-slate-500">
          Acceso exclusivo del Administrativo (sincronizado en todos sus dispositivos). Supervisores y Operadores o mantenedores
          no las ven: el Supervisor recibe las tareas ya estructuradas y puede solicitar permiso para revisar una parte.
        </p>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['', ...listarOperadoras()].map((o) => (
            <button key={o || 'todas'} type="button" onClick={() => setEmpresa(o)}
              className={`min-h-9 rounded-full px-3 py-1 text-xs font-semibold ${empresa === o ? 'text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}
              style={empresa === o ? { background: o ? colorOperadora(o) : '#334155' } : undefined}>
              {o || 'Todas'}
            </button>
          ))}
        </div>
        {!lista.length && <p className="text-sm text-slate-500">Sin documentos {verArchivados ? 'archivados' : 'vigentes'}.</p>}
        <ul className="space-y-2">
          {lista.map((d) => (
            <li key={d.id_documento} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: colorOperadora(d.operadora) }}>{d.operadora}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{d.nombre_archivo}</span>
                <span className="text-xs text-slate-500">{d.formato} · {d.total_actividades} tareas · {d.subido_por} · {fechaCorta(d.subido_en)}</span>
              </div>
              {d.avisos.length > 0 && <p className="mt-1 text-xs text-amber-800">⚠ {d.avisos.join(' · ')}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={`${botonSecundario} py-1.5 text-xs`} onClick={() => setAbierto(abierto === d.id_documento ? null : d.id_documento)}>
                  {abierto === d.id_documento ? 'Ocultar filas' : 'Ver filas estructuradas'}
                </button>
                {d.archivo_base64 && (
                  <a className={`${botonSecundario} py-1.5 text-xs`} href={d.archivo_base64} download={d.nombre_archivo}>
                    <Download className="size-4" /> Original
                  </a>
                )}
                <button type="button" className={`${botonSecundario} py-1.5 text-xs`} onClick={() => archivarPlanificacion(d.id_documento, !d.archivado)}>
                  {d.archivado ? <><ArchiveRestore className="size-4" /> Restaurar</> : <><Archive className="size-4" /> Archivar</>}
                </button>
              </div>
              {abierto === d.id_documento && <div className="mt-2"><TablaFilas filas={d.filas} /></div>}
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}

// ---------------------------------------------------------------------
// Supervisor
// ---------------------------------------------------------------------

export function AccesoPlanificacion({ usuario }: { usuario: Usuario }) {
  const operadora = usuario.operadora ?? '';
  const documentos = useColeccion('planificaciones', operadora);
  const solicitudes = useColeccion('solicitudes', operadora).filter((s) => s.clase !== 'incidencia');
  const [doc, setDoc] = useState('');
  const [parte, setParte] = useState('');
  const [motivo, setMotivo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');

  const vigentes = documentos.filter((d) => !d.archivado);
  const mias = useMemo(
    () => solicitudes.filter((s) => s.solicitante === usuario.id_usuario).sort((a, b) => b.creada_en.localeCompare(a.creada_en)),
    [solicitudes, usuario.id_usuario],
  );
  if (usuario.rol !== 'Supervisor') return null;
  const elegido = vigentes.some((d) => d.id_documento === doc) ? doc : (vigentes[0]?.id_documento ?? '');

  const enviar = () => {
    try {
      solicitarPermiso(usuario, elegido, parte, motivo);
      setMensaje('Solicitud enviada a Administración. Verás las filas aquí cuando la apruebe.');
      setError('');
      setParte('');
      setMotivo('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Tarjeta titulo="Planificación maestra (acceso restringido)" icono={<FileLock2 className="size-5" />}>
      <p className="text-xs text-slate-500">
        El documento maestro de {operadora} lo administra el Administrativo. Para revisar una parte (fecha, estación, sistema o
        palabra clave), envía una solicitud; si se aprueba, verás solo esas filas.
      </p>
      {vigentes.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">Aún no hay planificaciones publicadas para {operadora}.</p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-slate-500 sm:col-span-2">Documento
            <select className={`${campo} mt-1`} value={elegido} onChange={(e) => setDoc(e.target.value)}>
              {vigentes.map((d) => <option key={d.id_documento} value={d.id_documento}>{d.nombre_archivo} · {d.total_actividades} tareas</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-500">Parte a revisar
            <input className={`${campo} mt-1`} value={parte} onChange={(e) => setParte(e.target.value)} placeholder="p. ej. Quitumbe, 2026-12-12, frenos (vacío = todo)" />
          </label>
          <label className="text-xs text-slate-500">Motivo
            <input className={`${campo} mt-1`} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Para qué necesitas revisarla" />
          </label>
          <button type="button" className={`${botonPrimario} sm:col-span-2`} onClick={enviar}>
            <Send className="size-4" /> Solicitar permiso a Administración
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      {mensaje && !error && <p role="status" className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{mensaje}</p>}

      {mias.length > 0 && (
        <ul className="mt-3 space-y-2">
          {mias.map((s) => {
            const d = documentos.find((x) => x.id_documento === s.id_documento);
            return (
              <li key={s.id_solicitud} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <ChipEstado estado={s.estado} />
                  <span className="font-semibold">«{s.parte || 'todo el documento'}»</span>
                  <span className="text-xs text-slate-500">{s.nombre_documento} · {fechaCorta(s.creada_en)}</span>
                </p>
                {s.estado === 'aprobada' && d && <div className="mt-2"><TablaFilas filas={filasLiberadas(d, s.parte)} /></div>}
                {s.estado === 'rechazada' && <p className="mt-1 text-xs text-rose-700">Rechazada por {s.resuelta_por}.</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}
