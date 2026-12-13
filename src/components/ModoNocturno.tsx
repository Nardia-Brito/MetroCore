// Modo nocturno (oscuro/claro): turnos de 22:00 a 06:00 y proyección en salas oscuras.
// Se guarda en el dispositivo y se aplica antes del primer render (main.tsx) con la clase `oscuro` en <html>;
// los colores oscuros se definen en index.css sin tocar la estructura de los componentes.
import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

const CLAVE = 'metrocore:v1:modo-nocturno';
const oyentes = new Set<() => void>();

function leer(): boolean {
  try {
    return globalThis.localStorage?.getItem(CLAVE) === '1';
  } catch {
    return false;
  }
}

export function aplicarModoNocturno(activo = leer()) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('oscuro', activo);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', activo ? '#0b1220' : '#dc2626');
}

export function fijarModoNocturno(activo: boolean) {
  try {
    globalThis.localStorage?.setItem(CLAVE, activo ? '1' : '0');
  } catch { /* sin almacenamiento: solo esta sesión */ }
  aplicarModoNocturno(activo);
  oyentes.forEach((fn) => fn());
}

const suscribir = (fn: () => void) => {
  oyentes.add(fn);
  return () => void oyentes.delete(fn);
};

export const useModoNocturno = () => useSyncExternalStore(suscribir, leer, () => false);

/** Botón Modo nocturno. `sobreRojo`: se dibuja sobre la cabecera roja (móvil/tablet). */
export default function BotonModoNocturno({ sobreRojo = false, conTexto = false }: { sobreRojo?: boolean; conTexto?: boolean }) {
  const oscuro = useModoNocturno();
  const Icono = oscuro ? Sun : Moon;
  const texto = oscuro ? 'Modo claro' : 'Modo nocturno';
  return (
    <button type="button" onClick={() => fijarModoNocturno(!oscuro)} aria-pressed={oscuro} title={texto} aria-label={texto}
      className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold ring-1 transition ${
        sobreRojo ? 'bg-white/10 text-white ring-white/30 hover:bg-white/20' : 'bg-white text-slate-600 ring-slate-200 hover:bg-marca-50'}`}>
      <Icono className="size-4" />
      {conTexto && <span>{texto}</span>}
    </button>
  );
}
