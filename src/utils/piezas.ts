import { LINEA, type EstadoSemaforo, type Pieza, type Zona } from '../types/metro';

export const COLOR_SEMAFORO: Record<EstadoSemaforo, string> = {
  verde: '#22c55e',
  amarillo: '#f59e0b',
  rojo: '#ef4444',
};

/** Vida útil restante (%) con un decimal. */
export function calcularVidaUtil(km_actuales: number, ciclo_vida_km: number): number {
  if (!(ciclo_vida_km > 0)) return 0;
  const restante = ((ciclo_vida_km - km_actuales) / ciclo_vida_km) * 100;
  return Math.round(Math.min(100, Math.max(0, restante)) * 10) / 10;
}

/** Verde > 50 · Amarillo > 30 y <= 50 · Rojo <= 30 */
export function calcularSemaforo(porcentaje: number): EstadoSemaforo {
  if (porcentaje > 50) return 'verde';
  if (porcentaje > 30) return 'amarillo';
  return 'rojo';
}

/** Recalcula los campos derivados; úsalo siempre antes de guardar una pieza. */
export function actualizarEstadoPieza(pieza: Pieza, ahora = new Date()): Pieza {
  const porcentaje = calcularVidaUtil(pieza.km_actuales, pieza.ciclo_vida_km);
  return {
    ...pieza,
    porcentaje_vida_util: porcentaje,
    estado_semaforo: calcularSemaforo(porcentaje),
    ultima_actualizacion: ahora.toISOString(),
  };
}

/**
 * Normaliza nombres para emparejar mesh.name con id_pieza.
 * Tolera mayúsculas, espacios, guiones y el sufijo ".001" de Blender.
 */
export function normalizarIdPieza(nombre: string): string {
  return nombre
    .trim()
    .toLowerCase()
    .replace(/\.\d{3}$/, '')
    .replace(/[\s-]+/g, '_');
}

/** Códigos de 3 letras de metro_quito.glb (exportar_glb.py) → código de estación de MetroCore. */
const CODIGO_GLB: Record<string, Zona> = {
  qui: 'QU', mva: 'MV', sol: 'SO', cdt: 'CA', rec: 'RE', mag: 'MA', sfr: 'SF', ala: 'AL',
  ejo: 'EJ', uce: 'UC', pra: 'PR', car: 'LC', ina: 'IN', jip: 'JI', lab: 'LA',
};

/**
 * Objeto del .glb de la línea → estación. Acepta "estacion_ma", "Estacion-MA.001", "estacion_ma_anden"
 * y los nodos de metro_quito.glb: "estacion_qui" (disco) y "columna_qui" (columna de criticidad).
 */
export function zonaDeObjeto(nombre: string): Zona | null {
  const m = /^(?:estacion|columna)_([a-z]{2,3})(?:_|\d|$)/.exec(normalizarIdPieza(nombre));
  if (!m) return null;
  const z = (CODIGO_GLB[m[1]] ?? m[1].toUpperCase()) as Zona;
  return (LINEA as Zona[]).includes(z) ? z : null;
}

export const rutaModelo =(operadora: string) => `/models/${operadora.toLowerCase()}.glb`;

/**
 * Un .glb inexistente puede responder 200 con index.html (fallback de SPA),
 * por eso se validan los 4 bytes mágicos "glTF".
 */
export async function modeloDisponible(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-3' } });
    if (!res.ok || !res.body) return false;
    const lector = res.body.getReader();
    const { value } = await lector.read();
    await lector.cancel();
    return !!value && new TextDecoder().decode(value.slice(0, 4)) === 'glTF';
  } catch {
    return false;
  }
}
