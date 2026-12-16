// POST /api/imagenes: sube una imagen (el cuerpo son los bytes: WebP, PNG o
// JPEG) y responde { id }. Ver src/lib/imagenes.ts y "Imágenes" en PLAN.md.
//
//   200  guardada        400  no es una imagen     403  sin permiso
//   413  demasiado grande

import { puedeEditar } from '@/lib/acceso';
import { obtenerAlmacen } from '@/lib/almacen';
import { nuevoIdImagen, tipoDeBytes, TOPE_IMAGEN } from '@/lib/imagenes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const error = (status: number, mensaje: string) => Response.json({ ok: false, error: mensaje }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  if (!(await puedeEditar())) return error(403, 'No tienes permiso para editar.');
  const almacen = await obtenerAlmacen();
  if (almacen.soloLectura) return error(403, 'No se pueden subir imágenes: todavía no hay base de datos conectada.');
  if (Number(request.headers.get('content-length') ?? 0) > TOPE_IMAGEN) return error(413, 'La imagen pesa demasiado (máximo 3 MB).');
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > TOPE_IMAGEN) return error(413, 'La imagen pesa demasiado (máximo 3 MB).');
  const tipo = tipoDeBytes(bytes);
  if (!tipo) return error(400, 'El archivo no es una imagen PNG, JPEG o WebP.');
  const id = nuevoIdImagen();
  await almacen.guardarImagen(id, tipo, bytes);
  return Response.json({ ok: true, id }, { headers: { 'Cache-Control': 'no-store' } });
}
