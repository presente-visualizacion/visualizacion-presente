// Subir una imagen desde el navegador: se achica (lado mayor hasta 2000 px),
// se pasa a WebP (o PNG si el navegador no sabe hacer WebP) y se manda a
// /api/imagenes. Responde el id. Ver src/lib/imagenes.ts.

const LADO_MAXIMO = 2000;

export class ErrorImagen extends Error {}

export async function subirImagen(archivo: Blob): Promise<string> {
  let mapa: ImageBitmap;
  try {
    mapa = await createImageBitmap(archivo);
  } catch {
    throw new ErrorImagen('No se pudo abrir la imagen. Usa un archivo PNG, JPG o WebP (las imágenes EMF de PowerPoint no sirven: cópiala como imagen o guárdala como PNG).');
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(mapa.width, mapa.height));
  const ancho = Math.max(1, Math.round(mapa.width * escala));
  const alto = Math.max(1, Math.round(mapa.height * escala));
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new ErrorImagen('Este navegador no pudo procesar la imagen.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mapa, 0, 0, ancho, alto);
  mapa.close();
  const blob = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, 'image/webp', 0.9));
  if (!blob) throw new ErrorImagen('Este navegador no pudo procesar la imagen.');
  const respuesta = await fetch('/api/imagenes', { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'image/png' } });
  const cuerpo = (await respuesta.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!respuesta.ok || !cuerpo.id) throw new ErrorImagen(cuerpo.error ?? 'No se pudo subir la imagen. Intenta de nuevo.');
  return cuerpo.id;
}
