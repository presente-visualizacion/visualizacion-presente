import { describe, expect, it } from 'vitest';
import { filasDe } from '@/lib/datos';
import { aplicarVarias } from '@/lib/edicion/operaciones';
import { validarPresentacion } from '@/lib/edicion/validar';
import { cambiaAlgo, opsDePlanes, planesDeLibro } from '@/lib/excel/actualizar';
import { escribirLibro, type HojaNueva } from '@/lib/excel/escribir';
import { leerArchivo } from '@/lib/excel/leer';
import { hojasDeRespaldo } from '@/lib/respaldo';
import { muestra } from './muestra';

const libroDe = (hojas: HojaNueva[]) => leerArchivo('respaldo.xlsx', escribirLibro(hojas));

describe('subir el Excel que descarga la herramienta', () => {
  const p = muestra();
  const mes = p.periodos.at(-1)!;
  const opciones = { destino: { periodo: mes, nuevo: false }, ajustar: true, combinar: true, ahora: '2026-12-11T12:00:00.000Z' };

  it('ida y vuelta sin cambios: cada conjunto encuentra su hoja y no cambia nada', () => {
    for (const hojas of [hojasDeRespaldo(p), hojasDeRespaldo(p, new Date(), { meses: [mes] })]) {
      const planes = planesDeLibro(p, libroDe(hojas), opciones);
      for (const plan of planes) {
        expect(plan.motivo, plan.conjunto.nombre).toBeNull();
        expect(plan.cambios, plan.conjunto.nombre).toEqual({ agregadas: 0, quitadas: 0, celdas: 0 });
      }
    }
  });

  it('un número cambiado en Excel se ve como un cambio y se carga en el mes', () => {
    const hojas = hojasDeRespaldo(p, new Date(), { meses: [mes] });
    const conjunto = Object.values(p.datos).find((c) => c.porPeriodo && (filasDe(c, mes)?.length ?? 0) > 1)!;
    const hoja = hojas.find((h) => h.nombre !== 'Contenido' && h.nombre !== 'Textos' && h.filas[0]?.[0] === 'Mes' && hojas.indexOf(h) === 1 + Object.keys(p.datos).indexOf(conjunto.id))!;
    const columna = conjunto.columnas.findIndex((c) => c.tipo !== 'texto');
    const celda = hoja.filas[1][columna + 1];
    hoja.filas[1][columna + 1] = typeof celda === 'object' && celda ? { ...celda, valor: celda.valor + 1 } : 999;
    const planes = planesDeLibro(p, libroDe(hojas), opciones);
    const cambiados = planes.filter(cambiaAlgo);
    expect(cambiados.map((x) => x.conjunto.id)).toEqual([conjunto.id]);
    expect(cambiados[0].cambios.celdas).toBe(1);
    const ops = opsDePlanes(p, cambiados, opciones.destino);
    const { presentacion } = aplicarVarias(p, ops);
    expect(validarPresentacion(presentacion).ok).toBe(true);
    expect(filasDe(presentacion.datos[conjunto.id], mes)).not.toEqual(filasDe(conjunto, mes));
  });

  it('en un mes nuevo, se agrega el mes y los datos quedan solo ahí', () => {
    const destino = { periodo: '2099-01', nuevo: true };
    const planes = planesDeLibro(p, libroDe(hojasDeRespaldo(p, new Date(), { meses: [mes] })), { ...opciones, destino });
    const ops = opsDePlanes(p, planes, destino);
    expect(ops[0]).toMatchObject({ op: 'periodo.agregar', periodo: '2099-01' });
    const { presentacion } = aplicarVarias(p, ops);
    expect(presentacion.periodos.at(-1)).toBe('2099-01');
    expect(validarPresentacion(presentacion).ok).toBe(true);
  });
});
