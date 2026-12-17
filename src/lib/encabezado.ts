// La zona del título de las diapositivas de contenido (2026-12-16): su línea
// de color, su alto fijo y la opción de "abrirla" para poner bloques ahí.
// Ver "Zona del título" en PLAN.md.
//
// Las medidas son px del lienzo de 1280 x 720 y tienen que coincidir con las
// clases de `Contenido` en Diapositiva.tsx.

import { ajustarUbicacion, COLUMNAS_LIBRE, FILAS_LIBRE, MEDIO_X, MEDIO_Y } from './disposicion';
import type { Diapositiva, Presentacion, Ubicacion } from './tipos';

/** Alto de la zona del título con la letra al 100 %: título y subtítulo de una línea. */
export const ALTO_TITULO = 78;
/** Topes del alto que se puede elegir. */
export const ALTO_TITULO_MIN = 40;
export const ALTO_TITULO_MAX = 260;

/** Márgenes de la diapositiva de contenido (pt-[46px], pb-[26px]). */
export const MARGEN_ARRIBA = 46;
export const MARGEN_ABAJO = 26;
/** Entre la zona del título y los bloques (mt-[28px]). */
export const SEPARACION_TITULO = 28;
/** El pie: mt-[18px] y el logo de 26 px. */
export const ALTO_PIE = 44;
const ALTO_LIENZO = 720;

/** Alto de la zona del título de la diapositiva, en px del lienzo. */
export function altoEncabezado(d: Diapositiva, p: Pick<Presentacion, 'tema'>): number {
  if (d.encabezado?.alto) return d.encabezado.alto;
  const escala = ((p.tema.letra ?? 100) / 100) * ((d.letra ?? 100) / 100);
  return Math.round(ALTO_TITULO * escala);
}

/**
 * Cómo usa el espacio la diapositiva (solo cuenta con la disposición libre):
 * - 'cerrada': el título arriba y los bloques debajo (lo de siempre);
 * - 'abierta': los bloques también pueden ir junto al título;
 * - 'hoja': hoja libre, bloques y título en cualquier lugar, de borde a borde.
 */
export type ModoZona = 'cerrada' | 'abierta' | 'hoja';

export function modoZona(d: Diapositiva): ModoZona {
  if (d.disposicion !== 'libre') return 'cerrada';
  if (d.encabezado?.hoja) return 'hoja';
  return d.encabezado?.libre ? 'abierta' : 'cerrada';
}

/** true si los bloques pueden ir donde está el título (zona abierta u hoja libre). */
export const zonaAbierta = (d: Diapositiva) => modoZona(d) !== 'cerrada';

/** Id del título en la hoja libre: el editor lo mueve como a un bloque. */
export const TITULO_EN_HOJA = '__titulo';

/** Un rectángulo en px del lienzo. */
export interface Zona { izquierda: number; arriba: number; ancho: number; alto: number }

/** Márgenes a los lados de la diapositiva de contenido (px-[64px]). */
export const MARGEN_LADOS = 64;
const ANCHO_LIENZO = 1280;

/** Dónde empieza y cuánto mide la zona de los bloques, en px del lienzo. */
export function zonaBloques(d: Diapositiva, p: Pick<Presentacion, 'tema'>, modo: ModoZona | boolean = modoZona(d)): Zona {
  const m: ModoZona = modo === true ? 'abierta' : modo === false ? 'cerrada' : modo;
  // Hoja libre: la cuadrícula llega justo a los bordes (los bloques dejan su medio espacio).
  if (m === 'hoja') return { izquierda: MEDIO_X, arriba: MEDIO_Y, ancho: ANCHO_LIENZO - 2 * MEDIO_X, alto: ALTO_LIENZO - 2 * MEDIO_Y };
  const total = ALTO_LIENZO - MARGEN_ARRIBA - MARGEN_ABAJO - ALTO_PIE;
  const lados = { izquierda: MARGEN_LADOS, ancho: ANCHO_LIENZO - 2 * MARGEN_LADOS };
  if (m === 'abierta') return { ...lados, arriba: MARGEN_ARRIBA, alto: total };
  const titulo = altoEncabezado(d, p) + SEPARACION_TITULO;
  return { ...lados, arriba: MARGEN_ARRIBA + titulo, alto: total - titulo };
}

const pasoX = (z: Zona) => (z.ancho + 2 * MEDIO_X) / COLUMNAS_LIBRE;
const pasoY = (z: Zona) => (z.alto + 2 * MEDIO_Y) / FILAS_LIBRE;

/** La casilla que ocupa una ubicación (con su medio espacio), en px del lienzo. */
export function rectDe(u: Ubicacion, z: Zona): Zona {
  const x = z.izquierda - MEDIO_X + (u.columna - 1) * pasoX(z);
  const y = z.arriba - MEDIO_Y + (u.fila - 1) * pasoY(z);
  return { izquierda: x, arriba: y, ancho: u.ancho * pasoX(z), alto: u.alto * pasoY(z) };
}

/** La ubicación más parecida a ese rectángulo (casilla con su medio espacio) en la zona. */
export function ubicacionDeRect(r: Zona, z: Zona): Ubicacion {
  const columna = (x: number) => Math.round((x - (z.izquierda - MEDIO_X)) / pasoX(z)) + 1;
  const fila = (y: number) => Math.round((y - (z.arriba - MEDIO_Y)) / pasoY(z)) + 1;
  const c0 = Math.max(1, columna(r.izquierda));
  const f0 = Math.max(1, fila(r.arriba));
  return ajustarUbicacion({
    columna: c0,
    ancho: Math.max(1, columna(r.izquierda + r.ancho) - c0),
    fila: f0,
    alto: Math.max(1, fila(r.arriba + r.alto) - f0),
  });
}

/**
 * La misma ubicación vista en otra zona de bloques: queda en el mismo lugar
 * de la diapositiva (lo más cerca que permite la cuadrícula). Lo que quede
 * fuera se acomoda adentro.
 */
export function ubicacionEnOtraZona(u: Ubicacion, de: Zona | { arriba: number; alto: number }, a: Zona | { arriba: number; alto: number }): Ubicacion {
  const completa = (z: Zona | { arriba: number; alto: number }): Zona => ('ancho' in z ? z : { izquierda: MARGEN_LADOS, ancho: ANCHO_LIENZO - 2 * MARGEN_LADOS, ...z });
  return ubicacionDeRect(rectDe(u, completa(de)), completa(a));
}

/** Dónde está el título (su casilla con medio espacio) cuando no está en la hoja libre. */
export function rectTitulo(d: Diapositiva, p: Pick<Presentacion, 'tema'>): Zona {
  return { izquierda: MARGEN_LADOS - MEDIO_X, arriba: MARGEN_ARRIBA - MEDIO_Y, ancho: ANCHO_LIENZO - 2 * MARGEN_LADOS + 2 * MEDIO_X, alto: altoEncabezado(d, p) + 2 * MEDIO_Y };
}

/** Dónde va el título en la hoja libre (si no se movió, donde está siempre). */
export function ubicacionTitulo(d: Diapositiva, p: Pick<Presentacion, 'tema'>): Ubicacion {
  return d.encabezado?.ubicacion ?? ubicacionDeRect(rectTitulo(d, p), zonaBloques(d, p, 'hoja'));
}

/** Dónde está el pie (logo, mes y número), en la cuadrícula de la hoja libre. */
export function ubicacionPie(d: Diapositiva, p: Pick<Presentacion, 'tema'>): Ubicacion {
  const pie = { izquierda: MARGEN_LADOS - MEDIO_X, arriba: ALTO_LIENZO - MARGEN_ABAJO - 26 - MEDIO_Y, ancho: ANCHO_LIENZO - 2 * MARGEN_LADOS + 2 * MEDIO_X, alto: 26 + 2 * MEDIO_Y };
  return ubicacionDeRect(pie, zonaBloques(d, p, 'hoja'));
}

/** Filas de la cuadrícula (abierta) que tapa el título: los bloques nuevos van debajo. */
export function filasDelTitulo(d: Diapositiva, p: Pick<Presentacion, 'tema'>): number {
  const z = zonaBloques(d, p, 'abierta');
  return Math.min(FILAS_LIBRE - 2, Math.ceil((altoEncabezado(d, p) + MEDIO_Y) / pasoY(z)));
}
