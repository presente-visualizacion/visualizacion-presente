// Descargar datos en Excel desde el navegador (2026-12-11): sale lo que se ve
// ahora, también lo que se acaba de cambiar y aún se está guardando. El libro
// es el mismo del respaldo (src/lib/respaldo.ts), listo para editarlo y
// volver a subirlo con "Cargar Excel" o "Subir Excel con varios datos".

import type { OpcionesRespaldo } from '@/lib/respaldo';
import type { Presentacion } from '@/lib/tipos';

/** Nombre de archivo sin caracteres que Windows no acepta. */
export const nombreArchivo = (texto: string) => `${texto.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'datos'}.xlsx`;

export async function descargarExcel(p: Presentacion, opciones: OpcionesRespaldo, nombre: string): Promise<void> {
  const [{ escribirLibro }, { hojasDeRespaldo }] = await Promise.all([import('@/lib/excel/escribir'), import('@/lib/respaldo')]);
  const bytes = escribirLibro(hojasDeRespaldo(p, new Date(), opciones));
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo(nombre);
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
