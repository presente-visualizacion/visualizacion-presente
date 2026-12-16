// GET /api/imagenes/{id}: la imagen, con la misma clave que el resto del sitio.
// Una imagen no cambia nunca (otra imagen es otro id): se guarda en caché.

import { obtenerAlmacen } from '@/lib/almacen';
import { esIdImagen } from '@/lib/imagenes';

export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esIdImagen(id)) return new Response('No existe esa imagen.', { status: 404 });
  const imagen = await (await obtenerAlmacen()).obtenerImagen(id);
  if (!imagen) return new Response('No existe esa imagen.', { status: 404 });
  return new Response(imagen.bytes as BodyInit, {
    headers: {
      'Content-Type': imagen.tipo,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}
