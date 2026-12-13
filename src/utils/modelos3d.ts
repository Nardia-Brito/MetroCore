// Modelos .glb reales por pieza o subensamblaje (además del <operadora>.glb general).
// La tabla vive en src/data/modelos3d.json para que Mecánica la edite sin tocar código;
// scripts/verificar-glb.mjs lee el mismo archivo.
import tabla from '../data/modelos3d.json';

export interface ReglaNodo { id_pieza: string; nodos: string }
export interface ModeloDetalle {
  archivo: string;
  operadora: string;
  titulo: string;
  /** Pieza procedural cuyo lugar ocupa el .glb en la vista general (por defecto, la del resto). */
  ancla?: string;
  reglas: ReglaNodo[];
  resto: string;
}

export const MODELOS_DETALLE: ModeloDetalle[] = tabla.modelos;

export const urlModelo = (m: ModeloDetalle) => `/models/${m.archivo}`;

/** Piezas que muestra el modelo (las de las reglas y la del resto). */
export const piezasDelModelo = (m: ModeloDetalle) => [...new Set([...m.reglas.map((r) => r.id_pieza), m.resto])];

export const modelosDeOperadora = (operadora: string) =>
  MODELOS_DETALLE.filter((m) => m.operadora.toUpperCase() === operadora.toUpperCase());

export const modeloDePieza = (id_pieza: string, operadora: string) =>
  modelosDeOperadora(operadora).find((m) => piezasDelModelo(m).includes(id_pieza));

/**
 * id_pieza de una malla según su nombre y el de sus padres (de la malla hacia la raíz).
 * Se prueban el nombre de three.js (saneado, con sufijos "_1" en duplicados) y el original del .glb.
 */
export function piezaDeNodo(m: ModeloDetalle, cadena: string[]): string {
  for (const nombre of cadena) {
    const regla = m.reglas.find((r) => new RegExp(r.nodos, 'i').test(nombre.trim()));
    if (regla) return regla.id_pieza;
  }
  return m.resto;
}

/** Pieza que el modelo real reemplaza en la vista general. */
export const anclaDelModelo = (m: ModeloDetalle) => m.ancla ?? m.resto;
