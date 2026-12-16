import { describe, expect, it } from 'vitest';
import { esFilaTotal } from '@/components/bloques/Bloques';
import { almacenBd } from '@/lib/almacen/bd';
import { motorPglite } from '@/lib/almacen/motor';
import { hacerLugar } from '@/lib/disposicion';
import { aplicar, inversa, type Operacion } from '@/lib/edicion/operaciones';
import { opsInsertarBloque } from '@/lib/edicion/plantillas';
import { copiarDiapositiva, opsPegarDiapositiva } from '@/lib/edicion/portapapeles';
import { validarOperaciones, validarPresentacion } from '@/lib/edicion/validar';
import { esIdImagen, nuevoIdImagen, tipoDeBytes } from '@/lib/imagenes';
import { cambiarImagenes, esPaquete, FORMATO_PAQUETE, idDeNombre, imagenesQueUsa } from '@/lib/paquete';
import type { Presentacion } from '@/lib/tipos';
import { muestra } from './muestra';

function conImagen(): { p: Presentacion; bloque: string } {
  const p0 = muestra();
  const d = p0.diapositivas.find((x) => x.tipo === 'contenido')!;
  const r = opsInsertarBloque(p0, d.id, 'imagen')!;
  return { p: r.ops.reduce(aplicar, p0), bloque: r.bloque.id };
}

describe('bloque de imagen', () => {
  it('nace sin imagen, se le pone una y se deshace', () => {
    const { p, bloque } = conImagen();
    expect(validarPresentacion(p).ok).toBe(true);
    const id = nuevoIdImagen();
    expect(esIdImagen(id)).toBe(true);
    const op: Operacion = { op: 'imagen.poner', bloque, valor: { imagen: id, alt: 'Logo', ajuste: 'cubrir' } };
    expect(validarOperaciones([op]).ok).toBe(true);
    const p1 = aplicar(p, op);
    const b = p1.diapositivas.flatMap((d) => d.bloques).find((x) => x.id === bloque)!;
    expect(b).toMatchObject({ tipo: 'imagen', imagen: id, alt: 'Logo', ajuste: 'cubrir' });
    expect(validarPresentacion(p1).ok).toBe(true);
    const p2 = inversa(p, op).reduce(aplicar, p1);
    expect(p2.diapositivas.flatMap((d) => d.bloques).find((x) => x.id === bloque)).toMatchObject({ imagen: null });
    // Un id que no es de imagen no pasa (no se puede apuntar a cualquier ruta).
    expect(validarOperaciones([{ op: 'imagen.poner', bloque, valor: { imagen: '../../api/x' } }]).ok).toBe(false);
  });

  it('se copia y pega con la misma imagen', () => {
    const { p, bloque } = conImagen();
    const id = nuevoIdImagen();
    const p1 = aplicar(p, { op: 'imagen.poner', bloque, valor: { imagen: id } });
    const d = p1.diapositivas.find((x) => x.bloques.some((b) => b.id === bloque))!;
    const copia = copiarDiapositiva(p1, d.id, p1.periodos.at(-1)!)!;
    const destino = muestra();
    const r = opsPegarDiapositiva(destino, copia, null, destino.periodos.at(-1)!);
    if ('error' in r) throw new Error(r.error);
    const p2 = r.ops.reduce(aplicar, destino);
    expect(imagenesQueUsa(p2)).toEqual([id]);
    expect(validarPresentacion(p2).ok).toBe(true);
  });

  it('reconoce los tipos por los bytes', () => {
    expect(tipoDeBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('image/png');
    expect(tipoDeBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(tipoDeBytes(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(tipoDeBytes(new TextEncoder().encode('<svg onload="x">'))).toBeNull();
  });

  it('se guardan y se leen en la base', async () => {
    const motor = await motorPglite();
    const almacen = almacenBd(async () => motor, { muestra: muestra() });
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]);
    const id = nuevoIdImagen();
    await almacen.guardarImagen(id, 'image/png', bytes);
    await almacen.guardarImagen(id, 'image/png', new Uint8Array([9])); // otra vez: no cambia
    expect(await almacen.obtenerImagen(id)).toEqual({ tipo: 'image/png', bytes });
    expect(await almacen.obtenerImagen(nuevoIdImagen())).toBeNull();
  });
});

describe('archivo de la presentación', () => {
  it('lista y cambia las imágenes, también las de diapositivas quitadas', () => {
    const { p, bloque } = conImagen();
    const id = nuevoIdImagen();
    const p1 = aplicar(p, { op: 'imagen.poner', bloque, valor: { imagen: id } });
    const nuevo = nuevoIdImagen();
    const p2 = cambiarImagenes(p1, new Map([[id, nuevo]]));
    expect(imagenesQueUsa(p1)).toEqual([id]);
    expect(imagenesQueUsa(p2)).toEqual([nuevo]);
    expect(imagenesQueUsa(p1)).toEqual([id]); // no cambia la original
    expect(esPaquete({ formato: FORMATO_PAQUETE, version: 1, exportado: '', presentacion: p2, imagenes: [] })).toBe(true);
    expect(esPaquete(p2)).toBe(false);
    expect(idDeNombre('Presupuesto y Estrategia 2027')).toBe('presupuesto-y-estrategia-2027');
  });
});

describe('fondo de marca, filas de totales y lugar al insertar', () => {
  it('el degradado vale como fondo de diapositiva', () => {
    const p = muestra();
    const op: Operacion = { op: 'diapositiva.fondo', diapositiva: p.diapositivas[0].id, valor: 'degradado' };
    expect(validarOperaciones([op]).ok).toBe(true);
    expect(validarPresentacion(aplicar(p, op)).ok).toBe(true);
    expect(validarOperaciones([{ op: 'diapositiva.fondo', diapositiva: p.diapositivas[0].id, valor: 'url(x)' }]).ok).toBe(false);
  });

  it('filas de totales', () => {
    for (const t of ['Total', 'Total general', 'Total promedio:', 'TOTALES', 'Gran total']) expect(esFilaTotal(t)).toBe(true);
    for (const t of ['Totalmente', 'Subtotal', 'Bancolombia', '16 entidades']) expect(esFilaTotal(t)).toBe(false);
  });

  it('sin lugar, no aplasta un bloque: el nuevo va encima', () => {
    const r = hacerLugar([
      { id: 'a', ubicacion: { columna: 1, ancho: 48, fila: 1, alto: 22 } },
      { id: 'b', ubicacion: { columna: 1, ancho: 48, fila: 23, alto: 10 } },
    ]);
    expect(r.cambios).toEqual([]);
    expect(r.ubicacion).toEqual({ columna: 13, ancho: 24, fila: 9, alto: 12 });
  });
});
