// Imágenes subidas (2026-12-16): logos, diagramas y fotos de las diapositivas.
//
// - El navegador las achica (lado mayor hasta 2000 px) y las pasa a WebP antes
//   de subirlas (src/components/editor/subirImagen.ts): pesan poco y no llevan
//   nada ejecutable (un SVG podría).
// - Se guardan en la tabla `imagenes` (base64) y se sirven en
//   /api/imagenes/{id}, con la misma clave que el resto del sitio.
// - Nunca se borran: una copia del historial o una diapositiva quitada puede
//   seguir usándolas.
// Ver "Imágenes" en PLAN.md.

export const TIPOS_IMAGEN = ['image/webp', 'image/png', 'image/jpeg'] as const;
export type TipoImagen = (typeof TIPOS_IMAGEN)[number];

/** Tope de una imagen ya achicada. */
export const TOPE_IMAGEN = 3_000_000;

export function nuevoIdImagen(): string {
  const letras = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const azar = crypto.getRandomValues(new Uint8Array(20));
  return `img-${Array.from(azar, (n) => letras[n % letras.length]).join('')}`;
}

export const esIdImagen = (id: string) => /^img-[a-z0-9]{10,40}$/.test(id);

/** El tipo según los primeros bytes (no según lo que diga el navegador). */
export function tipoDeBytes(b: Uint8Array): TipoImagen | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

export const ruta = (id: string) => `/api/imagenes/${id}`;
