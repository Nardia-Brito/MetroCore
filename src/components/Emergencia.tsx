// Interfaz del modo híbrido de clima y del simulador de emergencias conectado entre roles.
import { useState } from 'react';
import {
  CheckCircle2, Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Droplets, Gauge, Hourglass, MapPin, RefreshCw,
  ShieldCheck, Siren, Sun, Thermometer, UserCheck, UserPlus, Users, Waves, X,
} from 'lucide-react';
import { useDetalle, type Detalle } from './DetalleIndicador';
import { googleWeatherConfigurado } from '../services/clima';
import { useAlertaPendiente, type EstadoClima } from '../hooks/useDatos';
import {
  asignarOperador, descartarAlerta, despacharTarea, finalizarEscenario, reportarAlerta, validarAlerta,
} from '../services/metroService';
import { LINEA, ZONAS, type Actividad, type Clima, type Escenario, type Pieza, type Usuario } from '../types/metro';
import {
  PRESETS, areaCaptacion, caudalEstacionLs, factoresProbabilidad, litrosPorM2, personalEnEstacion,
  type CriticidadEstacion, type NivelCarga,
} from '../utils/emergencia';
import { COLOR_SEMAFORO } from '../utils/piezas';
import { Tarjeta, botonPrimario, botonSecundario, campo } from './ui';

export function IconoClima({ clima, className = 'size-5' }: { clima: Clima | null; className?: string }) {
  const c = clima?.codigo_wmo ?? -1;
  if (c < 0) return <Cloud className={className} />;
  if (c >= 95) return <CloudLightning className={className} />;
  if (c >= 51) return <CloudRain className={className} />;
  if (c === 45 || c === 48) return <CloudFog className={className} />;
  if (c === 0) return <Sun className={className} />;
  if (c <= 2) return <CloudSun className={className} />;
  return <Cloud className={className} />;
}

const tonoProbabilidad = (p: number) => (p >= 50 ? 'text-red-600' : p >= 25 ? 'text-amber-600' : 'text-emerald-600');

function etiquetaFuente(c: EstadoClima): string {
  if (c.modo === 'simulacion') return 'Simulación de emergencia';
  if (c.fuente === 'real') return 'Google Weather · en vivo';
  if (c.fuente === 'cache') return 'Última lectura de Google Weather guardada (sin red)';
  if (c.fuente === 'referencia') {
    if (c.cargando && googleWeatherConfigurado) return 'Consultando Google Weather…';
    return googleWeatherConfigurado ? 'Referencia climatológica fija de Quito (sin red)' : 'Referencia climatológica fija de Quito (sin clave de Google Weather)';
  }
  return c.cargando ? 'Consultando Google Weather…' : 'Sin datos de clima';
}

const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) : '');
const litros = (n: number) => n.toLocaleString('es-EC', { maximumFractionDigits: 1 });

/** Detalle abrible de la probabilidad de incidente: cada factor con su dato, y el caudal estimado por estación. */
export function detalleProbabilidad(clima: EstadoClima, piezas: Pieza[], escenario: Escenario | null, probabilidad: number): Detalle {
  const c = clima.vigente;
  const rojas = piezas.filter((p) => p.estado_semaforo === 'rojo').sort((a, b) => a.porcentaje_vida_util - b.porcentaje_vida_util);
  return {
    titulo: 'Probabilidad de incidente hoy', valor: `${probabilidad} %`,
    contexto: `${etiquetaFuente(clima)} · lluvia: ${litros(litrosPorM2(c))} L por m² en la última hora`,
    grupos: [
      {
        titulo: 'datos que la forman', tono: 'azul',
        filas: factoresProbabilidad(c, piezas, escenario).map((f) => ({ etiqueta: f.etiqueta, valor: `+${litros(f.puntos)}`, detalle: f.dato })),
      },
      {
        titulo: 'estaciones: agua estimada que llega', tono: 'slate',
        filas: LINEA.map((z) => ({
          etiqueta: ZONAS[z], valor: `${litros(caudalEstacionLs(c, z))} L/s`,
          detalle: `${litros(litrosPorM2(c))} L/m² × ${areaCaptacion(z).toLocaleString('es-EC')} m² de captación supuesta`,
        })),
      },
      { titulo: 'piezas en rojo', tono: 'rojo', filas: rojas.map((p) => ({ etiqueta: p.nombre_visible, valor: `${p.porcentaje_vida_util} %`, detalle: `${p.operadora} · ${p.sistema}${p.zona ? ` · ${ZONAS[p.zona]}` : ''}` })), vacio: 'Sin piezas en rojo.' },
    ],
  };
}

/** Caja de probabilidad que se puede tocar para ver de dónde sale. */
function CajaProbabilidad({ clima, piezas, escenario, probabilidad, titulo }: {
  clima: EstadoClima; piezas: Pieza[]; escenario: Escenario | null; probabilidad: number; titulo: string;
}) {
  const abrir = useDetalle();
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => abrir(detalleProbabilidad(clima, piezas, escenario, probabilidad))}
      className="w-full rounded-xl bg-white p-3 text-center ring-1 ring-slate-200 transition hover:ring-marca-200 active:scale-[.99]">
      <p className="text-[11px] font-semibold uppercase text-slate-500">{titulo}</p>
      <p className={`text-3xl font-bold tabular-nums ${tonoProbabilidad(probabilidad)}`}>{probabilidad}%</p>
      <p className="text-[11px] font-semibold text-marca-700">Ver de dónde sale ›</p>
    </button>
  );
}

/** Nota visible de escalabilidad del clima (pedido del mentor). */
export function NotaEscalabilidadClima() {
  return (
    <p className="mt-2 rounded-lg bg-acento-50 p-2 text-[11px] leading-snug text-acento-700 ring-1 ring-acento-200">
      <strong>En producción:</strong> clima de fuentes locales más precisas de Quito (estaciones meteorológicas e hidrológicas
      de la ciudad) y sensores del Metro en túneles y pozos, una vez gestionados los permisos con los responsables institucionales.
      Hoy: clima general de Quito, no por estación.
    </p>
  );
}

// ---------------------------------------------------------------------
// Aviso visible para Administrativo, Supervisor y Operador
// ---------------------------------------------------------------------

export function AvisoEmergencia({ escenario, detalle }: { escenario: Escenario | null; detalle?: string }) {
  if (!escenario?.activo) return null;
  return (
    <div role="alert" className="mb-4 flex items-start gap-3 rounded-2xl border-2 border-acento-400 bg-marca-600 p-3 text-white shadow-lg shadow-marca-600/20">
      <span className="flex size-10 shrink-0 animate-pulse items-center justify-center rounded-xl bg-white text-marca-700">
        <Siren className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-tight">Alerta crítica · prioridad máxima · {escenario.titulo}</p>
        <p className="text-sm text-white/90">
          Estación crítica: <strong className="text-white underline decoration-2 underline-offset-2">{ZONAS[escenario.zona_critica]}</strong>
          {escenario.zonas_afectadas.length > 0 && <> · contiguas: {escenario.zonas_afectadas.map((z) => ZONAS[z]).join(', ')}</>}
          {' · '}severidad {escenario.severidad}/3 · reportada {hora(escenario.iniciado)} por {escenario.iniciado_por}
          {escenario.validado_por ? ` · validada por ${escenario.validado_por}${escenario.validado_en ? ` a las ${hora(escenario.validado_en)}` : ''}` : ''}
        </p>
        {detalle && <p className="mt-0.5 text-xs text-white/80">{detalle}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Panel de clima + simulador (Administrativo y Supervisor)
// ---------------------------------------------------------------------

export function PanelClima({ clima, probabilidad, escenario, usuario, piezas = [] }: {
  clima: EstadoClima; probabilidad: number; escenario: Escenario | null; usuario: Usuario; piezas?: Pieza[];
}) {
  const [preset, setPreset] = useState(PRESETS[0].preset);
  const [origen, setOrigen] = useState<'sensor' | 'ciudadano'>('sensor');
  const [aviso, setAviso] = useState('');
  const pendiente = useAlertaPendiente();
  const c = clima.vigente;
  const simulando = clima.modo === 'simulacion';
  const esAdmin = usuario.rol === 'Administrativo';
  const reportar = () => {
    try {
      const p = PRESETS.find((x) => x.preset === preset)!;
      reportarAlerta(p, `${usuario.nombre}${esAdmin ? '' : ` (Supervisor ${usuario.operadora ?? ''})`}`, esAdmin ? origen : 'supervisor');
      setAviso(esAdmin ? 'Alerta entrante registrada: valídala abajo para difundirla.' : 'Alerta enviada a Administración. Se difundirá a la cuadrilla cuando la valide.');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Tarjeta acento decoracion="friso" titulo="Clima de Quito y simulador de emergencia" icono={<IconoClima clima={c} />}
      accion={
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${simulando ? 'bg-marca-600 text-white' : 'bg-acento-100 text-acento-700'}`}>
          {simulando ? 'Modo simulación' : 'Modo real'}
        </span>
      }>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="text-2xl font-bold tabular-nums">{c ? `${c.temperatura_c} °C` : '—'} <span className="text-base font-medium text-slate-600">{c?.descripcion ?? 'Sin lectura'}</span></p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="flex items-center gap-1"><Droplets className="size-3.5" /> {c ? `${litros(litrosPorM2(c))} litros por m² en la última hora` : '—'}</span>
            <span className="flex items-center gap-1"><CloudRain className="size-3.5" /> {c ? `${c.prob_lluvia_pct} % de probabilidad de lluvia hoy` : '—'}</span>
            {c && (
              <span className="flex items-center gap-1"><Waves className="size-3.5" />
                hasta {litros(Math.max(...LINEA.map((z) => caudalEstacionLs(c, z))))} L/s de agua estimada hacia una estación
              </span>
            )}
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
            {etiquetaFuente(clima)}{clima.actualizado && !simulando ? ` · ${hora(clima.actualizado)}` : ''}
            {!simulando && (
              <button type="button" onClick={clima.refrescar} className="ml-1 rounded p-0.5 hover:bg-slate-100" aria-label="Actualizar clima">
                <RefreshCw className={`size-3 ${clima.cargando ? 'animate-spin' : ''}`} />
              </button>
            )}
          </p>
        </div>
        <div className="sm:w-44"><CajaProbabilidad clima={clima} piezas={piezas} escenario={escenario} probabilidad={probabilidad} titulo="Prob. incidente hoy" /></div>
      </div>
      <NotaEscalabilidadClima />


      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {simulando ? (
          esAdmin ? (
            <button type="button" className={`${botonSecundario} w-full`} onClick={finalizarEscenario}>
              <X className="size-4" /> Finalizar emergencia y volver a clima real
            </button>
          ) : <p className="text-xs text-slate-500">Emergencia validada por {escenario?.validado_por ?? 'Administración'}. Solo el Administrativo puede finalizarla.</p>
        ) : pendiente ? (
          <p className="flex w-full items-center gap-2 rounded-xl bg-acento-50 p-2 text-sm text-acento-700 ring-1 ring-acento-200">
            <Hourglass className="size-4 shrink-0" />
            {esAdmin ? 'Hay una alerta esperando tu validación (ver tarjeta «Alertas por validar»).' : `Alerta «${pendiente.titulo}» reportada: esperando validación de Administración.`}
          </p>
        ) : (
          <>
            <select className={`${campo} min-w-0 flex-1 truncate`} value={preset} onChange={(e) => setPreset(e.target.value)} aria-label="Escenario de emergencia">
              {PRESETS.map((p) => <option key={p.preset} value={p.preset}>{p.titulo}</option>)}
            </select>
            {esAdmin && (
              <select className={`${campo} sm:w-40`} value={origen} onChange={(e) => setOrigen(e.target.value as 'sensor' | 'ciudadano')} aria-label="Origen de la alerta">
                <option value="sensor">Sensor</option>
                <option value="ciudadano">Reporte ciudadano</option>
              </select>
            )}
            <button type="button" className={`${botonPrimario} shrink-0 ring-2 ring-acento-400`} onClick={reportar}>
              <Siren className="size-4" /> {esAdmin ? 'Simular alerta entrante' : 'Reportar a Administración'}
            </button>
          </>
        )}
      </div>
      {aviso && <p role="status" className="mt-2 text-xs text-slate-600">{aviso}</p>}
      {escenario?.activo && <p className="mt-2 text-xs text-slate-500">Referencia: {escenario.referencia}</p>}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------
// Administrativo: bandeja de alertas críticas por validar (cascada)
// ---------------------------------------------------------------------

const ORIGEN: Record<string, string> = { sensor: 'Sensor', ciudadano: 'Reporte ciudadano', supervisor: 'Supervisor', simulacion: 'Simulación' };

export function AlertasPorValidar({ usuario }: { usuario: Usuario }) {
  const pendiente = useAlertaPendiente();
  const [resultado, setResultado] = useState('');
  if (!pendiente && !resultado) return null;
  const validar = () => {
    try {
      const { tareas } = validarAlerta(usuario);
      setResultado(`Alerta validada y difundida como prioridad máxima. ${tareas.length} tarea(s) de emergencia asignadas (una por operadora); los supervisores ven quién no tiene señal para avisar por radio.`);
    } catch (e) {
      setResultado(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <section role="alert" className="mb-4 rounded-2xl border-2 border-marca-600 bg-white p-4 shadow-lg shadow-marca-600/10">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-marca-700">
        <ShieldCheck className="size-4" /> Alertas por validar · solo Administrativo
      </p>
      {pendiente ? (
        <>
          <p className="mt-1 text-lg font-bold leading-tight">{pendiente.titulo}</p>
          <p className="text-sm text-slate-600">
            Origen: {ORIGEN[pendiente.origen_alerta ?? 'simulacion']} · reportada por {pendiente.iniciado_por} a las {hora(pendiente.iniciado)}
            {' · '}estación crítica {ZONAS[pendiente.zona_critica]} · severidad {pendiente.severidad}/3
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Flujo en cascada: la alerta aún NO llega a Supervisores ni a Operadores o mantenedores. Al validarla se difunde a todos los
            dispositivos con red y se crea una tarea prioritaria por operadora.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" className={`${botonPrimario} ring-2 ring-acento-400`} onClick={validar}>
              <CheckCircle2 className="size-4" /> Validar y difundir (OK)
            </button>
            <button type="button" className={botonSecundario} onClick={() => { descartarAlerta(); setResultado('Alerta descartada: no se difundió.'); }}>
              <X className="size-4" /> Descartar (falsa alarma)
            </button>
          </div>
        </>
      ) : null}
      {resultado && <p role="status" className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{resultado}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------
// Operador: panel vertical con clima, probabilidad, progreso y carga
// ---------------------------------------------------------------------

const ESTILO_CARGA: Record<NivelCarga, { texto: string; clase: string }> = {
  tranquilo: { texto: 'Tranquilo', clase: 'bg-emerald-100 text-emerald-800' },
  moderado: { texto: 'Moderado', clase: 'bg-amber-100 text-amber-800' },
  pesado: { texto: 'Pesado', clase: 'bg-red-100 text-red-800' },
};

export function PanelOperador({ clima, probabilidad, hechas, total, carga, piezas = [], escenario = null }: {
  clima: EstadoClima; probabilidad: number; hechas: number; total: number; carga: { valor: number; nivel: NivelCarga };
  piezas?: Pieza[]; escenario?: Escenario | null;
}) {
  const c = clima.vigente;
  const pct = total ? Math.round((hechas / total) * 100) : 0;
  return (
    <aside className="space-y-3 rounded-2xl border border-acento-200 border-t-4 border-t-acento-400 bg-panel p-4 shadow-sm" aria-label="Clima y carga del día">
      <div className="flex items-center gap-3">
        <span className={`flex size-12 items-center justify-center rounded-xl ${clima.modo === 'simulacion' ? 'bg-marca-600 text-white' : 'bg-acento-100 text-acento-700'}`}>
          <IconoClima clima={c} className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-xl font-bold tabular-nums leading-tight">{c ? `${c.temperatura_c} °C` : '—'}</p>
          <p className="truncate text-sm text-slate-600">{c?.descripcion ?? 'Sin datos de clima'}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200"><dt className="flex items-center gap-1 text-slate-500"><Droplets className="size-3" /> Lluvia última hora</dt><dd className="font-semibold">{c ? `${litros(litrosPorM2(c))} L por m²` : '—'}</dd></div>
        <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200"><dt className="flex items-center gap-1 text-slate-500"><CloudRain className="size-3" /> Lluvia hoy</dt><dd className="font-semibold">{c ? `${c.prob_lluvia_pct} % prob.` : '—'}</dd></div>
      </dl>
      <CajaProbabilidad clima={clima} piezas={piezas} escenario={escenario} probabilidad={probabilidad} titulo="Probabilidad de incidente hoy" />
      <p className="-mt-1 text-center text-[11px] text-slate-500">{etiquetaFuente(clima)}</p>
      <div>
        <p className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span className="flex items-center gap-1"><Gauge className="size-3.5" /> Progreso del turno</span>
          <span className="tabular-nums">{hechas}/{total}</span>
        </p>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-marca-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-slate-500">{hechas} realizadas · {total - hechas} pendientes</p>
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-xs font-semibold text-slate-600"><Thermometer className="size-3.5" /> Carga del día</span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${ESTILO_CARGA[carga.nivel].clase}`}>{ESTILO_CARGA[carga.nivel].texto}</span>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------
// Supervisor: estación más crítica y personal disponible vs. asignado
// ---------------------------------------------------------------------

export function EstacionCritica({ estacion, escenario, operadora, usuarios, actividades, hoy }: {
  estacion: CriticidadEstacion | undefined; escenario: Escenario | null; operadora: string;
  usuarios: Usuario[]; actividades: Actividad[]; hoy: string;
}) {
  const [mensaje, setMensaje] = useState('');
  if (!estacion) return null;
  const personal = personalEnEstacion(estacion.zona, usuarios, actividades, hoy);
  const sinAsignar = actividades.filter((a) => a.operadora === operadora && a.fecha === hoy && !a.operador_asignado && a.estado === 'pendiente');
  const descripcion = escenario?.activo
    ? `Respuesta a emergencia: ${escenario.titulo}. Inspección y aseguramiento en ${ZONAS[estacion.zona]}.`
    : `Inspección preventiva prioritaria en ${ZONAS[estacion.zona]} (estación más crítica).`;

  const despachar = (u: Usuario) => {
    const pendienteAdmin = sinAsignar[0];
    if (pendienteAdmin) {
      asignarOperador(pendienteAdmin.id_actividad, u);
      setMensaje(`${u.nombre} recibió la prioridad enviada por Administración.`);
    } else {
      despacharTarea({ operadora, zona: estacion.zona, descripcion, origen: 'emergencia', operador: u });
      setMensaje(`Tarea prioritaria creada y asignada a ${u.nombre}.`);
    }
  };

  const Persona = ({ u, nota, accion }: { u: Usuario; nota: string; accion?: boolean }) => (
    <li className="flex items-center gap-2 py-1.5 text-sm">
      <span className="min-w-0 flex-1"><span className="font-medium">{u.nombre}</span> <span className="text-xs text-slate-500">{nota}</span></span>
      {accion && (
        <button type="button" onClick={() => despachar(u)} className="flex items-center gap-1 rounded-lg bg-marca-600 px-2 py-1 text-xs font-semibold text-white hover:bg-marca-700">
          <UserPlus className="size-3.5" /> Asignar
        </button>
      )}
    </li>
  );

  return (
    <Tarjeta acento titulo={`Estación más crítica · ${estacion.nombre}`} icono={<MapPin className="size-5" />}
      accion={<span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-800 ring-1 ring-slate-200"><span aria-hidden className="size-2.5 rounded-full" style={{ background: COLOR_SEMAFORO[estacion.estado] }} />{estacion.puntaje} pts</span>}>
      <p className="text-xs text-slate-500">{estacion.motivos.join(' · ') || 'Sin alertas en la estación.'}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white p-2 ring-1 ring-slate-200"><p className="text-xl font-bold text-emerald-600">{personal.disponibles.length}</p><p className="text-[11px] text-slate-500">disponibles aquí</p></div>
        <div className="rounded-xl bg-white p-2 ring-1 ring-slate-200"><p className="text-xl font-bold text-marca-600">{personal.asignados.length}</p><p className="text-[11px] text-slate-500">asignados</p></div>
        <div className="rounded-xl bg-white p-2 ring-1 ring-slate-200"><p className="text-xl font-bold text-acento-600">{personal.enOtrasEstaciones.length}</p><p className="text-[11px] text-slate-500">libres en otras</p></div>
      </div>
      {sinAsignar.length > 0 && (
        <p className="mt-3 rounded-xl bg-acento-50 p-2 text-xs text-acento-700 ring-1 ring-acento-200">
          Administración envió {sinAsignar.length} tarea(s) prioritaria(s) sin operador: asígnala con un clic.
        </p>
      )}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <p className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-500"><UserCheck className="size-3.5" /> Disponibles para redirigir</p>
          <ul className="divide-y divide-slate-100">
            {personal.disponibles.map((u) => <Persona key={u.id_usuario} u={u} nota={`base ${ZONAS[estacion.zona]}`} accion />)}
            {personal.enOtrasEstaciones.map((u) => <Persona key={u.id_usuario} u={u} nota={`base ${u.zona_base ? ZONAS[u.zona_base] : 'sin base'}`} accion />)}
            {!personal.disponibles.length && !personal.enOtrasEstaciones.length && <li className="py-1.5 text-sm text-slate-500">Todo el personal está asignado.</li>}
          </ul>
        </div>
        <div>
          <p className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-500"><Users className="size-3.5" /> Activos / asignados</p>
          <ul className="divide-y divide-slate-100">
            {personal.asignados.map(({ usuario: u, actividad: a }) => (
              <Persona key={u.id_usuario} u={u} nota={`${a.estado === 'en_progreso' ? 'en curso' : 'pendiente'}: ${a.nombre_pieza}${a.zona ? ` (${ZONAS[a.zona]})` : ''}`} />
            ))}
            {!personal.asignados.length && <li className="py-1.5 text-sm text-slate-500">Nadie asignado en esta estación.</li>}
          </ul>
        </div>
      </div>
      {mensaje && <p role="status" className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{mensaje}</p>}
    </Tarjeta>
  );
}
