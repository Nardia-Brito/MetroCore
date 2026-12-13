// Piezas visuales pequeñas que comparten las vistas.
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { EstadoActividad, EstadoSemaforo, Pieza } from '../types/metro';
import { COLOR_SEMAFORO } from '../utils/piezas';
import { aMinutos } from '../utils/fechas';
import { FrisoPoligonal, SiluetaVagon } from './Decoracion';

export function Tarjeta({ titulo, icono, accion, children, className = '', acento = false, decoracion }: {
  titulo?: ReactNode; icono?: ReactNode; accion?: ReactNode; children: ReactNode; className?: string;
  /** true = tarjeta de Hermes: borde y detalles en el azul de acento. */
  acento?: boolean;
  /** Estética de referencia, solo en tarjetas clave: friso poligonal inferior y/o silueta de vagón al fondo. */
  decoracion?: 'friso' | 'vagon' | 'ambos';
}) {
  const friso = decoracion === 'friso' || decoracion === 'ambos';
  const vagon = decoracion === 'vagon' || decoracion === 'ambos';
  return (
    <section className={`min-w-0 rounded-2xl border bg-panel p-4 shadow-sm ${acento ? 'border-acento-200 border-t-4 border-t-acento-400' : 'border-slate-200'} ${friso || vagon ? 'con-friso' : ''} ${friso ? 'con-friso-pie' : ''} ${className}`}>
      {vagon && <SiluetaVagon className="-right-6 top-6 hidden w-[26rem] max-w-[70%] sm:block" />}
      {(titulo || accion) && (
        <header className="mb-3 flex flex-wrap items-center gap-2">
          {icono && <span className={acento ? 'text-acento-600' : 'text-marca-600'}>{icono}</span>}
          <h2 className="min-w-[min(12rem,100%)] flex-1 font-semibold text-slate-800">{titulo}</h2>
          {accion}
        </header>
      )}
      <div>{children}</div>
      {friso && <FrisoPoligonal />}
    </section>
  );
}

export function Kpi({ etiqueta, valor, detalle, tono = 'slate', onAbrir }: {
  etiqueta: string; valor: ReactNode; detalle?: ReactNode; tono?: 'slate' | 'verde' | 'ambar' | 'rojo' | 'azul';
  /** Indicador abrible: al tocarlo se ve la lista de actividades o informes que forman el número. */
  onAbrir?: () => void;
}) {
  const color = { slate: 'text-slate-900', verde: 'text-emerald-600', ambar: 'text-amber-600', rojo: 'text-red-600', azul: 'text-acento-600' }[tono];
  const cuerpo = (
    <>
      <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
        <span className="min-w-0 flex-1">{etiqueta}</span>
        {onAbrir && <ChevronRight className="size-4 shrink-0 text-marca-600" aria-hidden />}
      </p>
      <p className={`mt-1 break-words text-2xl font-bold tabular-nums ${color}`}>{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-slate-500">{detalle}</p>}
      {onAbrir && <p className="mt-1 text-[11px] font-semibold text-marca-700">Ver de dónde sale</p>}
    </>
  );
  const base = 'min-w-0 rounded-2xl border border-slate-200 border-l-4 border-l-marca-600 bg-panel p-3 text-left shadow-sm';
  if (!onAbrir) return <div className={base}>{cuerpo}</div>;
  return (
    <button type="button" onClick={onAbrir} aria-haspopup="dialog"
      className={`${base} w-full transition hover:border-marca-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-marca-600 active:scale-[.99]`}>
      {cuerpo}
    </button>
  );
}
/** Interruptor accesible (≥ 44 px de alto con su etiqueta). */
export function Interruptor({ activo, onCambiar, etiqueta, descripcion }: {
  activo: boolean; onCambiar: (v: boolean) => void; etiqueta: ReactNode; descripcion?: ReactNode;
}) {
  return (
    <button type="button" role="switch" aria-checked={activo} onClick={() => onCambiar(!activo)}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-1 text-left">
      <span className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition ${activo ? 'bg-emerald-500' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${activo ? 'left-5.5' : 'left-0.5'}`} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{etiqueta}</span>
        {descripcion && <span className="block text-xs text-slate-500">{descripcion}</span>}
      </span>
    </button>
  );
}

export const ETIQUETA_SEMAFORO: Record<EstadoSemaforo, string> = {
  verde: 'Óptimo (> 50 %)',
  amarillo: 'Vigilar (31–50 %)',
  rojo: 'Crítico (≤ 30 %)',
};

export function BarraVida({ pieza, compacta = false }: { pieza: Pieza; compacta?: boolean }) {
  const color = COLOR_SEMAFORO[pieza.estado_semaforo];
  const unidad = pieza.unidad_vida ?? 'km';
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs text-slate-600">
        <span>Vida útil restante</span>
        <strong className="text-sm tabular-nums" style={{ color }}>{pieza.porcentaje_vida_util}%</strong>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar"
        aria-valuenow={pieza.porcentaje_vida_util} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pieza.porcentaje_vida_util}%`, background: color }} />
      </div>
      {!compacta && (
        <p className="mt-1 text-xs tabular-nums text-slate-500">
          Desgaste: {pieza.km_actuales.toLocaleString('es-EC')} / {pieza.ciclo_vida_km.toLocaleString('es-EC')} {unidad}
          {' · '}alerta al 30 % restante ({Math.round(pieza.ciclo_vida_km * 0.7).toLocaleString('es-EC')} {unidad})
        </p>
      )}
    </div>
  );
}

export function PuntoSemaforo({ estado }: { estado: EstadoSemaforo }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: COLOR_SEMAFORO[estado] }} />;
}

const ESTILO_ESTADO: Record<EstadoActividad, string> = {
  pendiente: 'bg-slate-100 text-slate-700',
  en_progreso: 'bg-acento-100 text-acento-700',
  completada: 'bg-emerald-100 text-emerald-800',
  cancelada: 'bg-rose-100 text-rose-700',
};

export function EstadoChip({ estado }: { estado: EstadoActividad }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTILO_ESTADO[estado]}`}>
      {estado.replace('_', ' ')}
    </span>
  );
}

/** ¿La hora `ahora` (HH:mm) cae dentro del rango "HH:mm-HH:mm"? Tolera el cruce de medianoche. */
export function dentroDeRango(rango: string, ahora: string): boolean {
  const [a, b] = rango.split('-').map((h) => aMinutos(h));
  const t = aMinutos(ahora);
  if ([a, b, t].some(Number.isNaN)) return false;
  return a <= b ? t >= a && t < b : t >= a || t < b;
}

export const campo = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-marca-600 focus:ring-2 focus:ring-marca-100 disabled:bg-slate-100 disabled:text-slate-400';
export const botonPrimario = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-marca-600/20 hover:bg-marca-700 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50';
export const botonSecundario = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-marca-200 hover:bg-marca-50 hover:text-marca-700 active:scale-[.98] disabled:opacity-50';
export const botonHermes = 'inline-flex items-center justify-center gap-2 rounded-xl bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm ring-2 ring-acento-400 hover:bg-marca-700 active:scale-[.98] disabled:opacity-50';

/** Colores de gráficos: rojo de marca, azul de acento, verde y grises neutros. */
export const GRAFICO = { marca: '#dc2626', acento: '#2563eb', verde: '#15803d', neutro: '#94a3b8', neutroOscuro: '#475569' };

/** Color estable por operadora (sin verde/ámbar/rojo puros para no confundir con el semáforo). */
const PALETA: Record<string, string> = { CAF: '#b91c1c', ALSTOM: '#0369a1', CFMQ: '#334155' };
const EXTRA = ['#be185d', '#4f46e5', '#0e7490', '#57534e', '#9333ea'];
export function colorOperadora(op: string): string {
  if (PALETA[op]) return PALETA[op];
  let h = 0;
  for (const ch of op) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA[h % EXTRA.length];
}
/** Color de la operadora para TEXTO: en modo nocturno se aclara (variable --aclarar-texto) para mantener el contraste. */
export const colorTextoOperadora = (op: string) => `color-mix(in oklab, ${colorOperadora(op)}, white var(--aclarar-texto, 0%))`;
