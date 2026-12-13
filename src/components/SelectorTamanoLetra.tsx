// Accesibilidad (feedback del mentor): tamaño de letra Normal / Grande / Extra grande.
// Escala la fuente raíz; como Tailwind usa rem, toda la interfaz crece de forma proporcional.
// La preferencia se guarda en el dispositivo y se aplica antes del primer render (main.tsx).
import { useSyncExternalStore } from 'react';
import { Type } from 'lucide-react';

export type TamanoLetra = 'normal' | 'grande' | 'extra';

const CLAVE = 'metrocore:v1:tamano-letra';
export const OPCIONES_LETRA: { id: TamanoLetra; etiqueta: string; corta: string; escala: string }[] = [
  // «Normal» ya parte de 17 px (no 16) para que se lea bien proyectado en la sala del jurado.
  { id: 'normal', etiqueta: 'Normal', corta: 'A', escala: '106.25%' },
  { id: 'grande', etiqueta: 'Grande', corta: 'A+', escala: '120%' },
  { id: 'extra', etiqueta: 'Extra grande', corta: 'A++', escala: '135%' },
];

const oyentes = new Set<() => void>();

function leer(): TamanoLetra {
  try {
    const v = globalThis.localStorage?.getItem(CLAVE);
    return OPCIONES_LETRA.some((o) => o.id === v) ? (v as TamanoLetra) : 'normal';
  } catch {
    return 'normal';
  }
}

export function aplicarTamanoLetra(t: TamanoLetra = leer()) {
  const op = OPCIONES_LETRA.find((o) => o.id === t)!;
  if (typeof document !== 'undefined') {
    document.documentElement.style.fontSize = op.escala;
    document.documentElement.dataset.tamanoLetra = t;
  }
}

export function fijarTamanoLetra(t: TamanoLetra) {
  try {
    globalThis.localStorage?.setItem(CLAVE, t);
  } catch { /* sin almacenamiento: solo esta sesión */ }
  aplicarTamanoLetra(t);
  oyentes.forEach((fn) => fn());
}

const suscribir = (fn: () => void) => {
  oyentes.add(fn);
  return () => void oyentes.delete(fn);
};

export const useTamanoLetra = () => useSyncExternalStore(suscribir, leer, () => 'normal' as TamanoLetra);

/** `sobreRojo`: se dibuja sobre la cabecera roja (móvil/tablet). */
export default function SelectorTamanoLetra({ sobreRojo = false, conTitulo = false }: { sobreRojo?: boolean; conTitulo?: boolean }) {
  const actual = useTamanoLetra();
  return (
    <div className="flex items-center gap-1.5">
      {conTitulo && (
        <span className={`flex items-center gap-1 text-xs font-medium ${sobreRojo ? 'text-white/90' : 'text-slate-500'}`}>
          <Type className="size-3.5" /> Letra
        </span>
      )}
      <div role="radiogroup" aria-label="Tamaño de letra"
        className={`inline-flex rounded-lg p-0.5 ring-1 ${sobreRojo ? 'bg-white/10 ring-white/30' : 'bg-white ring-slate-200'}`}>
        {OPCIONES_LETRA.map((o) => {
          const activo = o.id === actual;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={activo} aria-label={`Tamaño de letra ${o.etiqueta}`}
              title={`Letra ${o.etiqueta}`} onClick={() => fijarTamanoLetra(o.id)}
              className={`min-h-9 min-w-9 rounded-md px-1.5 text-xs font-bold leading-none transition ${
                activo
                  ? sobreRojo ? 'bg-white text-marca-700' : 'bg-marca-600 text-white'
                  : sobreRojo ? 'text-white hover:bg-white/15' : 'text-slate-600 hover:bg-marca-50'}`}>
              {o.corta}
            </button>
          );
        })}
      </div>
    </div>
  );
}
