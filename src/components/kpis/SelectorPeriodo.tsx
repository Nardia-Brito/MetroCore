// Tipo de periodo (Semana | Mes | Trimestre | Año | Corte) y navegador ◀ [periodo exacto ▾] ▶ con su selector.
import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { sumarDias } from '../../utils/fechas';
import {
  MESES, MESES_CORTOS, TIPOS, corteSel, etiqueta, lunesDe, periodoDe, semanaIso, tieneDatos, tramo, vecino,
  type Corte, type Seleccion, type TipoPeriodo,
} from '../../kpis/periodos';

const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const celda = (activa: boolean, habilitada: boolean) =>
  `min-h-9 rounded-lg text-sm font-semibold ${activa ? 'bg-[var(--tk-azul)] text-white' : habilitada ? 'text-[var(--tk-texto)] ring-1 ring-[var(--tk-borde)] hover:bg-[var(--tk-sel)]' : 'cursor-not-allowed text-[var(--tk-suave)] opacity-45 ring-1 ring-[var(--tk-borde)]'}`;

export default function SelectorPeriodo({ seleccion, onCambiar, onTipo, fechas, cortes, hoy }: {
  seleccion: Seleccion;
  onCambiar: (s: Seleccion) => void;
  onTipo: (t: TipoPeriodo) => void;
  /** Fechas con datos (ordenadas): los periodos sin datos van en gris y no se pueden elegir. */
  fechas: string[];
  cortes: Corte[];
  hoy: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto]);

  const anterior = vecino(seleccion, -1, fechas, cortes);
  const siguiente = vecino(seleccion, 1, fechas, cortes);
  const elegir = (s: Seleccion) => { onCambiar(s); setAbierto(false); };
  const flecha = 'flex size-9 items-center justify-center rounded-lg text-[var(--tk-azul)] hover:bg-[var(--tk-sel)] disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      <div role="group" aria-label="Tipo de periodo" className="flex max-w-full flex-wrap gap-0.5 rounded-xl bg-[var(--tk-tarjeta)] p-1 ring-1 ring-[var(--tk-borde)]">
        {TIPOS.map((t) => (
          <button key={t.id} type="button" onClick={() => onTipo(t.id)} aria-pressed={seleccion.tipo === t.id}
            className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${seleccion.tipo === t.id ? 'bg-[#C8102E] text-white' : 'text-[var(--tk-suave)] hover:text-[var(--tk-texto)]'}`}>
            {t.etiqueta}
          </button>
        ))}
      </div>
      <div ref={raiz} className="relative flex min-w-0 max-w-full items-center gap-0.5 rounded-xl bg-[var(--tk-tarjeta)] p-1 ring-1 ring-[var(--tk-borde)]">
        <button type="button" className={flecha} disabled={!anterior} onClick={() => anterior && onCambiar(anterior)} aria-label="Periodo anterior con datos">
          <ChevronLeft className="size-5" />
        </button>
        <button type="button" onClick={() => setAbierto((x) => !x)} aria-haspopup="dialog" aria-expanded={abierto}
          className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg bg-[var(--tk-sel)] px-3 text-sm font-bold text-[var(--tk-azul)]">
          <CalendarDays className="size-4 shrink-0" />
          <span className="truncate">{etiqueta(seleccion, hoy)}</span>
          <ChevronDown className="size-4 shrink-0" />
        </button>
        <button type="button" className={flecha} disabled={!siguiente} onClick={() => siguiente && onCambiar(siguiente)} aria-label="Periodo siguiente con datos">
          <ChevronRight className="size-5" />
        </button>
        {abierto && (
          <div role="dialog" aria-label="Elegir periodo"
            className="absolute left-0 top-full z-30 mt-2 w-[min(19.5rem,calc(100vw-2rem))] rounded-2xl bg-[var(--tk-tarjeta)] p-3 shadow-xl ring-1 ring-[var(--tk-borde)]">
            {seleccion.tipo === 'semana' && <Calendario seleccion={seleccion} fechas={fechas} onElegir={elegir} />}
            {(seleccion.tipo === 'mes' || seleccion.tipo === 'trimestre') && <Rejilla seleccion={seleccion} fechas={fechas} onElegir={elegir} />}
            {seleccion.tipo === 'anio' && <Anios seleccion={seleccion} fechas={fechas} onElegir={elegir} hoy={hoy} />}
            {seleccion.tipo === 'corte' && <Cortes seleccion={seleccion} cortes={cortes} onElegir={elegir} />}
          </div>
        )}
      </div>
    </div>
  );
}

function Cabecera({ texto, onAntes, onDespues }: { texto: string; onAntes: () => void; onDespues: () => void }) {
  const b = 'flex size-8 items-center justify-center rounded-lg text-[var(--tk-azul)] hover:bg-[var(--tk-sel)]';
  return (
    <div className="mb-2 flex items-center justify-between">
      <button type="button" className={b} onClick={onAntes} aria-label="Anterior"><ChevronLeft className="size-5" /></button>
      <p className="font-bold text-[var(--tk-texto)]">{texto}</p>
      <button type="button" className={b} onClick={onDespues} aria-label="Siguiente"><ChevronRight className="size-5" /></button>
    </div>
  );
}

/** Semana: calendario del mes con el número de semana ISO; se marca la semana entera. */
function Calendario({ seleccion, fechas, onElegir }: { seleccion: Seleccion; fechas: string[]; onElegir: (s: Seleccion) => void }) {
  const [mes, setMes] = useState(seleccion.desde.slice(0, 7));
  const [a, m] = mes.split('-').map(Number);
  const primero = `${mes}-01`;
  const ultimo = `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`;
  const semanas: string[] = [];
  for (let l = lunesDe(primero); l <= ultimo; l = sumarDias(l, 7)) semanas.push(l);
  const mover = (d: number) => { const x = new Date(a, m - 1 + d, 1); setMes(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); };
  return (
    <div>
      <Cabecera texto={`${mayus(MESES[m - 1])} ${a}`} onAntes={() => mover(-1)} onDespues={() => mover(1)} />
      <div className="tk-mono grid grid-cols-8 gap-y-1 text-center text-xs">
        {['Sem', 'L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <span key={d} className="py-1 font-semibold text-[var(--tk-suave)]">{d}</span>)}
      </div>
      <div className="space-y-1">
        {semanas.map((l) => {
          const s = periodoDe('semana', l);
          const con = tieneDatos(fechas, s.desde, s.hasta);
          const activa = s.valor === seleccion.valor;
          return (
            <button key={l} type="button" disabled={!con} onClick={() => onElegir(s)} aria-pressed={activa}
              aria-label={`Semana ${semanaIso(l).semana} · ${tramo(s.desde, s.hasta)}${con ? '' : ' · sin datos'}`}
              className={`tk-mono grid w-full grid-cols-8 rounded-lg py-1.5 text-center text-sm ${activa ? 'bg-[var(--tk-azul)] font-bold text-white' : con ? 'text-[var(--tk-texto)] hover:bg-[var(--tk-sel)]' : 'cursor-not-allowed text-[var(--tk-suave)] opacity-50'}`}>
              <span className={activa ? '' : 'font-bold text-[var(--tk-azul)]'}>{semanaIso(l).semana}</span>
              {Array.from({ length: 7 }, (_, i) => {
                const d = sumarDias(l, i);
                return <span key={d} className={d.slice(0, 7) !== mes && !activa ? 'opacity-45' : ''}>{+d.slice(8)}</span>;
              })}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-[var(--tk-suave)]">Toca una fila para elegir la semana. Gris: sin datos.</p>
    </div>
  );
}

/** Mes: cuadrícula de meses del año · Trimestre: T1 a T4 del año. Flechas para cambiar de año. */
function Rejilla({ seleccion, fechas, onElegir }: { seleccion: Seleccion; fechas: string[]; onElegir: (s: Seleccion) => void }) {
  const [anio, setAnio] = useState(+seleccion.desde.slice(0, 4));
  const tipo = seleccion.tipo as 'mes' | 'trimestre';
  const items = tipo === 'mes'
    ? MESES_CORTOS.map((n, i) => ({ texto: mayus(n), s: periodoDe('mes', `${anio}-${String(i + 1).padStart(2, '0')}-01`) }))
    : [1, 2, 3, 4].map((q) => ({ texto: `T${q}`, s: periodoDe('trimestre', `${anio}-${String(q * 3 - 2).padStart(2, '0')}-01`) }));
  return (
    <div>
      <Cabecera texto={String(anio)} onAntes={() => setAnio(anio - 1)} onDespues={() => setAnio(anio + 1)} />
      <div className={`grid gap-1.5 ${tipo === 'mes' ? 'grid-cols-4' : 'grid-cols-2'}`}>
        {items.map(({ texto, s }) => {
          const con = tieneDatos(fechas, s.desde, s.hasta);
          return (
            <button key={s.valor} type="button" disabled={!con} onClick={() => onElegir(s)} aria-pressed={s.valor === seleccion.valor}
              className={celda(s.valor === seleccion.valor, con)}>
              {texto}{tipo === 'trimestre' && <span className="block text-[11px] font-medium opacity-80">{MESES_CORTOS[+s.desde.slice(5, 7) - 1]} – {MESES_CORTOS[+s.hasta.slice(5, 7) - 1]}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Anios({ seleccion, fechas, onElegir, hoy }: { seleccion: Seleccion; fechas: string[]; onElegir: (s: Seleccion) => void; hoy: string }) {
  const anios = [...new Set([...fechas.map((f) => f.slice(0, 4)), hoy.slice(0, 4)])].sort().reverse();
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {anios.map((a) => {
        const s = periodoDe('anio', `${a}-01-01`);
        const con = tieneDatos(fechas, s.desde, s.hasta);
        return <button key={a} type="button" disabled={!con} onClick={() => onElegir(s)} aria-pressed={s.valor === seleccion.valor} className={celda(s.valor === seleccion.valor, con)}>{a}</button>;
      })}
    </div>
  );
}

/** Corte: cada carga de avisos o ficha del Metro, con su inicio y fin, y al final un rango personalizado. */
function Cortes({ seleccion, cortes, onElegir }: { seleccion: Seleccion; cortes: Corte[]; onElegir: (s: Seleccion) => void }) {
  const [desde, setDesde] = useState(seleccion.desde);
  const [hasta, setHasta] = useState(seleccion.hasta);
  const valido = !!desde && !!hasta && desde <= hasta;
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[#C8102E]">Cortes disponibles</p>
      <div className="space-y-1.5">
        {cortes.map((c) => {
          const activa = c.desde === seleccion.desde && c.hasta === seleccion.hasta;
          return (
            <button key={`${c.desde}_${c.hasta}_${c.nombre}`} type="button" disabled={!c.conDatos} onClick={() => onElegir(corteSel(c.desde, c.hasta))} aria-pressed={activa}
              className={`block w-full rounded-xl p-2.5 text-left ring-1 ${activa ? 'bg-[var(--tk-sel)] ring-2 ring-[var(--tk-azul)]' : c.conDatos ? 'ring-[var(--tk-borde)] hover:bg-[var(--tk-sel)]' : 'cursor-not-allowed opacity-50 ring-[var(--tk-borde)]'}`}>
              <span className="block text-sm font-bold text-[var(--tk-texto)]">Corte {tramo(c.desde, c.hasta)}</span>
              <span className="block text-xs text-[var(--tk-suave)]">{c.nombre} · {c.detalle}</span>
            </button>
          );
        })}
      </div>
      <p className="mb-1.5 mt-3 text-xs font-bold uppercase tracking-wide text-[#C8102E]">Rango personalizado…</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold text-[var(--tk-texto)]">Desde
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="mt-1 block min-h-10 w-full rounded-lg bg-[var(--tk-tarjeta)] px-2 text-sm ring-1 ring-[var(--tk-borde)]" />
        </label>
        <label className="text-xs font-semibold text-[var(--tk-texto)]">Hasta
          <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="mt-1 block min-h-10 w-full rounded-lg bg-[var(--tk-tarjeta)] px-2 text-sm ring-1 ring-[var(--tk-borde)]" />
        </label>
      </div>
      {!valido && <p className="mt-1 text-xs tk-rojo">«Desde» debe ser anterior o igual a «Hasta».</p>}
      <button type="button" disabled={!valido} onClick={() => onElegir(corteSel(desde, hasta))}
        className="mt-2 min-h-10 w-full rounded-xl bg-[#C8102E] text-sm font-bold text-white disabled:opacity-50">
        Aplicar rango
      </button>
    </div>
  );
}
