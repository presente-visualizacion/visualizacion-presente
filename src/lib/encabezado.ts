// La zona del título de las diapositivas de contenido (2026-12-16): su línea
// de color, su alto fijo y la opción de "abrirla" para poner bloques ahí.
// Ver "Zona del título" en PLAN.md.
//
// Las medidas son px del lienzo de 1280 x 720 y tienen que coincidir con las
// clases de `Contenido` en Diapositiva.tsx.

import { ajustarUbicacion, FILAS_LIBRE, MEDIO_Y } from './disposicion';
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

/** true si la zona del título está abierta (solo cuenta con la disposición libre). */
export const zonaAbierta = (d: Diapositiva) => Boolean(d.encabezado?.libre) && d.disposicion === 'libre';

/** Dónde empieza y cuánto mide la zona de los bloques, en px del lienzo. */
export function zonaBloques(d: Diapositiva, p: Pick<Presentacion, 'tema'>, abierta = zonaAbierta(d)): { arriba: number; alto: number } {
  const total = ALTO_LIENZO - MARGEN_ARRIBA - MARGEN_ABAJO - ALTO_PIE;
  if (abierta) return { arriba: MARGEN_ARRIBA, alto: total };
  const titulo = altoEncabezado(d, p) + SEPARACION_TITULO;
  return { arriba: MARGEN_ARRIBA + titulo, alto: total - titulo };
}

/**
 * La misma ubicación vista en otra zona de bloques: queda en el mismo lugar
 * de la diapositiva (lo más cerca que permite la cuadrícula). Lo que quede
 * fuera se acomoda adentro.
 */
export function ubicacionEnOtraZona(u: Ubicacion, de: { arriba: number; alto: number }, a: { arriba: number; alto: number }): Ubicacion {
  const paso = (z: { alto: number }) => (z.alto + 2 * MEDIO_Y) / FILAS_LIBRE;
  const y = (fila: number) => de.arriba - MEDIO_Y + (fila - 1) * paso(de);
  const fila = (yy: number) => Math.round((yy - (a.arriba - MEDIO_Y)) / paso(a)) + 1;
  const desde = fila(y(u.fila));
  const hasta = fila(y(u.fila + u.alto));
  const nuevaFila = Math.max(1, desde);
  return ajustarUbicacion({ ...u, fila: nuevaFila, alto: Math.max(1, hasta - nuevaFila) });
}

/** Filas de la cuadrícula (abierta) que tapa el título: los bloques nuevos van debajo. */
export function filasDelTitulo(d: Diapositiva, p: Pick<Presentacion, 'tema'>): number {
  const z = zonaBloques(d, p, true);
  const paso = (z.alto + 2 * MEDIO_Y) / FILAS_LIBRE;
  return Math.min(FILAS_LIBRE - 2, Math.ceil((altoEncabezado(d, p) + MEDIO_Y) / paso));
}
