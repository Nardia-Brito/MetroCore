// Elementos gráficos de la identidad MetroCore (estética de referencia):
//  · FrisoPoligonal: franja inferior de triángulos rojos, como la base de las tarjetas destacadas.
//  · SiluetaVagon: vagón del metro en línea fina, detrás del contenido y con muy baja opacidad.
// Son decorativos (aria-hidden, sin eventos) y nunca tapan texto: el contenido va en una capa superior
// (`relative z-10`) y la tarjeta reserva el alto del friso con padding inferior.
import { useMemo } from 'react';

const ROJOS = ['#b91c1c', '#dc2626', '#ef4444', '#991b1b', '#f87171', '#c81e1e', '#e11d48'];

/** Generador determinista: el mismo friso en cada render (sin parpadeos). */
function aleatorio(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Polígonos de una franja de 400 × 40 con picos irregulares. */
function triangulos(semilla: number, picos: number) {
  const r = aleatorio(semilla);
  const ancho = 400;
  const paso = ancho / picos;
  const cima = Array.from({ length: picos + 1 }, (_, i) => ({ x: i * paso + (i && i < picos ? (r() - 0.5) * paso * 0.5 : 0), y: 6 + r() * 22 }));
  const medio = Array.from({ length: picos }, (_, i) => ({ x: (cima[i].x + cima[i + 1].x) / 2 + (r() - 0.5) * paso * 0.3, y: 26 + r() * 10 }));
  const out: { d: string; fill: string; op: number }[] = [];
  for (let i = 0; i < picos; i++) {
    const a = cima[i], b = cima[i + 1], m = medio[i];
    const color = () => ROJOS[Math.floor(r() * ROJOS.length)];
    out.push({ d: `M${a.x},40 L${a.x},${a.y} L${m.x},${m.y} Z`, fill: color(), op: 0.85 + r() * 0.15 });
    out.push({ d: `M${a.x},${a.y} L${b.x},${b.y} L${m.x},${m.y} Z`, fill: color(), op: 0.7 + r() * 0.3 });
    out.push({ d: `M${b.x},40 L${b.x},${b.y} L${m.x},${m.y} Z`, fill: color(), op: 0.85 + r() * 0.15 });
    out.push({ d: `M${a.x},40 L${m.x},${m.y} L${b.x},40 Z`, fill: color(), op: 1 });
  }
  return out;
}

export function FrisoPoligonal({ alto = 28, semilla = 7, picos = 22, className = '' }: {
  alto?: number; semilla?: number; picos?: number; className?: string;
}) {
  const polys = useMemo(() => triangulos(semilla, picos), [semilla, picos]);
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 400 40" preserveAspectRatio="none"
      className={`friso-poligonal pointer-events-none absolute inset-x-0 bottom-0 w-full ${className}`} style={{ height: alto }}>
      {polys.map((p, i) => <path key={i} d={p.d} fill={p.fill} fillOpacity={p.op} stroke={p.fill} strokeWidth={0.4} />)}
    </svg>
  );
}

/** Silueta de vagón (dos coches) en trazo fino. `tono` claro sobre fondos rojos. */
export function SiluetaVagon({ className = '', tono = 'oscuro' }: { className?: string; tono?: 'oscuro' | 'claro' }) {
  const trazo = tono === 'claro' ? '#ffffff' : 'currentColor';
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 520 150" fill="none"
      className={`silueta-vagon pointer-events-none absolute select-none ${tono === 'claro' ? 'opacity-25' : 'text-slate-400 opacity-[0.16]'} ${className}`}>
      {/* coche 1 */}
      <rect x="4" y="10" width="250" height="104" rx="14" stroke={trazo} strokeWidth="3" />
      <rect x="22" y="26" width="46" height="24" rx="5" fill={trazo} fillOpacity="0.55" />
      <rect x="82" y="26" width="46" height="24" rx="5" fill={trazo} fillOpacity="0.55" />
      <rect x="190" y="26" width="46" height="24" rx="5" fill={trazo} fillOpacity="0.55" />
      <rect x="138" y="20" width="22" height="92" rx="3" stroke={trazo} strokeWidth="2.5" />
      <rect x="160" y="20" width="22" height="92" rx="3" stroke={trazo} strokeWidth="2.5" />
      {/* coche 2 con cabina */}
      <path d="M266 10 H470 Q512 12 514 70 V114 H266 Z" stroke={trazo} strokeWidth="3" strokeLinejoin="round" />
      <rect x="282" y="26" width="46" height="24" rx="5" fill={trazo} fillOpacity="0.55" />
      <rect x="400" y="26" width="46" height="24" rx="5" fill={trazo} fillOpacity="0.55" />
      <path d="M470 22 Q500 26 504 62 H470 Z" fill={trazo} fillOpacity="0.55" />
      <rect x="344" y="20" width="22" height="92" rx="3" stroke={trazo} strokeWidth="2.5" />
      <rect x="366" y="20" width="22" height="92" rx="3" stroke={trazo} strokeWidth="2.5" />
      {/* ruedas y riel */}
      {[40, 90, 170, 220, 300, 350, 430, 480].map((x) => (
        <g key={x}>
          <circle cx={x} cy="122" r="9" stroke={trazo} strokeWidth="2.5" />
          <path d={`M${x - 4} 122 H${x + 4} M${x} 118 V126`} stroke={trazo} strokeWidth="2" />
        </g>
      ))}
      <path d="M0 136 H520" stroke={trazo} strokeWidth="3" />
    </svg>
  );
}
