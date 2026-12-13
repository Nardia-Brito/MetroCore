// Clima de Quito con Google Weather (Weather API de Google Maps Platform). La clave va en .env como
// VITE_GOOGLE_WEATHER_API_KEY (restríngela por dominio en Google Cloud: en una app web la clave viaja al navegador).
// Solo se envían las coordenadas fijas de la ciudad. Sin clave o sin red se usa la última lectura guardada y,
// si tampoco existe, la referencia climatológica fija de Quito por mes. El viento no se usa en MetroCore.
import type { Clima } from '../types/metro';

const CLAVE_API = (import.meta.env?.VITE_GOOGLE_WEATHER_API_KEY as string | undefined)?.trim() ?? '';
export const googleWeatherConfigurado = CLAVE_API.length > 0;

const QUITO = { lat: -0.2201, lng: -78.5123 };
const BASE = 'https://weather.googleapis.com/v1';
const params = () => `key=${encodeURIComponent(CLAVE_API)}&location.latitude=${QUITO.lat}&location.longitude=${QUITO.lng}&languageCode=es&unitsSystem=METRIC`;

const CLAVE = 'metrocore:v1:clima';

export type FuenteClima = 'real' | 'cache' | 'referencia' | 'sin_datos';

/**
 * Referencia fija de Quito por mes (enero = 0): probabilidad media de lluvia diaria (%) y
 * temperatura media (°C). Régimen bimodal: lluvias feb–may y oct–nov, verano jun–sep.
 * Supuesto del equipo a partir de climatologías públicas; se reemplaza por la lectura en vivo.
 */
export const REFERENCIA_QUITO: { prob: number; temp: number }[] = [
  { prob: 60, temp: 14 }, { prob: 70, temp: 14 }, { prob: 75, temp: 14 }, { prob: 80, temp: 14 },
  { prob: 60, temp: 14 }, { prob: 35, temp: 14 }, { prob: 20, temp: 14.5 }, { prob: 20, temp: 15 },
  { prob: 40, temp: 15 }, { prob: 65, temp: 14.5 }, { prob: 65, temp: 14 }, { prob: 60, temp: 14 },
];

export function climaReferencia(fecha = new Date()): Clima {
  const r = REFERENCIA_QUITO[fecha.getMonth()];
  return {
    temperatura_c: r.temp,
    precipitacion_mm_h: r.prob >= 60 ? 0.4 : 0,
    prob_lluvia_pct: r.prob,
    codigo_wmo: r.prob >= 60 ? 61 : 2,
    descripcion: `Referencia climatológica de ${fecha.toLocaleString('es-EC', { month: 'long' })}`,
  };
}

export interface LecturaClima {
  clima: Clima | null;
  fuente: FuenteClima;
  actualizado: string | null; // ISO de la lectura
  error?: string;
}

/** Códigos WMO → texto en español (también para los escenarios simulados). */
export function describirWMO(codigo: number): string {
  if (codigo === 0) return 'Despejado';
  if (codigo <= 2) return 'Parcialmente nublado';
  if (codigo === 3) return 'Nublado';
  if (codigo === 45 || codigo === 48) return 'Neblina';
  if (codigo >= 51 && codigo <= 57) return 'Llovizna';
  if (codigo >= 61 && codigo <= 67) return codigo >= 65 ? 'Lluvia fuerte' : 'Lluvia';
  if (codigo >= 71 && codigo <= 77) return 'Granizo / aguanieve';
  if (codigo >= 80 && codigo <= 82) return codigo === 82 ? 'Chubascos violentos' : 'Chubascos';
  if (codigo >= 95) return 'Tormenta eléctrica';
  return 'Variable';
}

/** Tipo de condición de Google Weather (CLEAR, LIGHT_RAIN, THUNDERSTORM…) → código WMO equivalente (para el icono). */
export function codigoDeCondicion(tipo = ''): number {
  const t = tipo.toUpperCase();
  if (t.includes('THUNDER')) return 95;
  if (t.includes('HAIL') || t.includes('SNOW')) return 71;
  if (t.includes('HEAVY')) return t.includes('SHOWER') ? 82 : 65;
  if (t.includes('SHOWER')) return 80;
  if (t.includes('LIGHT_RAIN') || t.includes('DRIZZLE')) return 51;
  if (t.includes('RAIN')) return 61;
  if (t.includes('FOG') || t.includes('HAZE') || t.includes('MIST')) return 45;
  if (t === 'CLEAR') return 0;
  if (t === 'MOSTLY_CLEAR' || t === 'PARTLY_CLOUDY') return 2;
  if (t.includes('CLOUD')) return 3;
  return 3;
}

export interface RespuestaGoogleActual {
  weatherCondition?: { type?: string; description?: { text?: string } };
  temperature?: { degrees?: number };
  precipitation?: { probability?: { percent?: number }; qpf?: { quantity?: number } };
}
export interface RespuestaGoogleDias {
  forecastDays?: {
    daytimeForecast?: { precipitation?: { probability?: { percent?: number } } };
    nighttimeForecast?: { precipitation?: { probability?: { percent?: number } } };
  }[];
}

/**
 * Convierte las respuestas de Google Weather (condiciones actuales + pronóstico del día).
 * qpf = lluvia de la última hora en mm = litros por m². Devuelve null si viene incompleta.
 */
export function interpretarGoogleWeather(actual: RespuestaGoogleActual, dias?: RespuestaGoogleDias): Clima | null {
  const temp = actual.temperature?.degrees;
  if (typeof temp !== 'number') return null;
  const codigo = codigoDeCondicion(actual.weatherCondition?.type);
  const hoy = dias?.forecastDays?.[0];
  const probDia = Math.max(
    hoy?.daytimeForecast?.precipitation?.probability?.percent ?? 0,
    hoy?.nighttimeForecast?.precipitation?.probability?.percent ?? 0,
  );
  const texto = actual.weatherCondition?.description?.text?.trim();
  return {
    temperatura_c: Math.round(temp * 10) / 10,
    precipitacion_mm_h: Math.round((actual.precipitation?.qpf?.quantity ?? 0) * 10) / 10,
    prob_lluvia_pct: Math.max(probDia, actual.precipitation?.probability?.percent ?? 0),
    codigo_wmo: codigo,
    descripcion: texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : describirWMO(codigo),
  };
}

function leerCache(): LecturaClima | null {
  try {
    const crudo = globalThis.localStorage?.getItem(CLAVE);
    if (!crudo) return null;
    const { clima, actualizado } = JSON.parse(crudo) as { clima: Clima; actualizado: string };
    return { clima, actualizado, fuente: 'cache' };
  } catch {
    return null;
  }
}

export const climaEnCache = (): LecturaClima => leerCache() ?? { clima: climaReferencia(), fuente: 'referencia', actualizado: null };

async function pedir<T>(ruta: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE}/${ruta}?${params()}${ruta.startsWith('forecast') ? '&days=1&pageSize=1' : ''}`, { signal });
  if (!res.ok) throw new Error(`Google Weather respondió ${res.status}`);
  return (await res.json()) as T;
}

export async function obtenerClimaQuito(timeoutMs = 6000): Promise<LecturaClima> {
  if (!googleWeatherConfigurado) {
    const cache = leerCache();
    return cache ?? { clima: climaReferencia(), fuente: 'referencia', actualizado: null, error: 'Sin clave de Google Weather en .env' };
  }
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), timeoutMs);
  try {
    const [actual, dias] = await Promise.all([
      pedir<RespuestaGoogleActual>('currentConditions:lookup', control.signal),
      pedir<RespuestaGoogleDias>('forecast/days:lookup', control.signal).catch(() => undefined),
    ]);
    const clima = interpretarGoogleWeather(actual, dias);
    if (!clima) throw new Error('Respuesta de clima incompleta');
    const actualizado = new Date().toISOString();
    try {
      globalThis.localStorage?.setItem(CLAVE, JSON.stringify({ clima, actualizado }));
    } catch { /* sin almacenamiento: solo en memoria */ }
    return { clima, fuente: 'real', actualizado };
  } catch (e) {
    const cache = leerCache();
    const error = e instanceof Error ? (e.name === 'AbortError' ? 'Sin respuesta del servicio de clima' : e.message) : String(e);
    return cache ? { ...cache, error } : { clima: climaReferencia(), fuente: 'referencia', actualizado: null, error };
  } finally {
    clearTimeout(t);
  }
}
