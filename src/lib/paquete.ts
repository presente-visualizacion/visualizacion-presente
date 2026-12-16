// Archivo de una presentación completa (2026-12-16): la presentación y sus
// imágenes en un solo .json, para pasarla de un sitio a otro o traer una
// preparada fuera de la herramienta sin que sus datos pasen por el
// repositorio (que es público). Se descarga en Más → "Archivo de la
// presentación" y se trae en el inicio con "Importar presentación". Ver
// "Importar y exportar" en PLAN.md.

import type { Bloque, Presentacion } from './tipos';

export const FORMATO_PAQUETE = 'visualizacion-presente';

export interface ImagenPaquete {
  id: string;
  tipo: string;
  /** Bytes en base64. */
  datos: string;
}

export interface Paquete {
  formato: typeof FORMATO_PAQUETE;
  version: 1;
  exportado: string;
  presentacion: Presentacion;
  imagenes: ImagenPaquete[];
}

export function esPaquete(x: unknown): x is Paquete {
  const p = x as Partial<Paquete> | null;
  return Boolean(p && typeof p === 'object' && p.formato === FORMATO_PAQUETE && p.version === 1 && p.presentacion && Array.isArray(p.imagenes));
}

function bloquesDe(p: Presentacion): Bloque[] {
  return [...p.diapositivas.flatMap((d) => d.bloques), ...(p.guardadas ?? []).flatMap((g) => g.diapositiva.bloques)];
}

/** Ids de las imágenes que usa la presentación (también en diapositivas quitadas). */
export function imagenesQueUsa(p: Presentacion): string[] {
  return [...new Set(bloquesDe(p).flatMap((b) => (b.tipo === 'imagen' && b.imagen ? [b.imagen] : [])))];
}

/** La misma presentación con las imágenes cambiadas de id (al importar, cada una se sube de nuevo). */
export function cambiarImagenes(p: Presentacion, nuevos: Map<string, string>): Presentacion {
  const copia = structuredClone(p);
  for (const b of bloquesDe(copia)) if (b.tipo === 'imagen' && b.imagen && nuevos.has(b.imagen)) b.imagen = nuevos.get(b.imagen)!;
  return copia;
}

/** Id para una presentación nueva a partir de su nombre ("Presupuesto 2027" → "presupuesto-2027"). */
export function idDeNombre(nombre: string): string {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'presentacion';
}
