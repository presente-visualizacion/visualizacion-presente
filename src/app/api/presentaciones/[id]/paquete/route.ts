// GET /api/presentaciones/[id]/paquete: la presentación con sus imágenes en un
// .json, para importarla en otro sitio (ver src/lib/paquete.ts).

import { obtenerAlmacen } from '@/lib/almacen';
import { FORMATO_PAQUETE, imagenesQueUsa, type Paquete } from '@/lib/paquete';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const almacen = await obtenerAlmacen();
  const guardada = await almacen.obtener(id);
  if (!guardada) return Response.json({ error: 'No existe esa presentación.' }, { status: 404 });
  const imagenes: Paquete['imagenes'] = [];
  for (const idImagen of imagenesQueUsa(guardada.presentacion)) {
    const imagen = await almacen.obtenerImagen(idImagen);
    if (imagen) imagenes.push({ id: idImagen, tipo: imagen.tipo, datos: Buffer.from(imagen.bytes).toString('base64') });
  }
  const paquete: Paquete = { formato: FORMATO_PAQUETE, version: 1, exportado: new Date().toISOString(), presentacion: guardada.presentacion, imagenes };
  const nombre = `${guardada.presentacion.nombre.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'presentacion'}.json`;
  return new Response(JSON.stringify(paquete), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="presentacion.json"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      'Cache-Control': 'no-store',
    },
  });
}
