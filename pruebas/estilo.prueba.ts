// Ajustes del 2026-12-16: línea y zona del título, color del título de los
// bloques, bordes y cuadros, figuras, grupos y fijos, y quitar bloques de
// algunos meses.

import { describe, expect, it } from 'vitest';
import { conSusGrupos, moverJuntos } from '@/components/editor/MoverBloques';
import { opsMostrarEnMeses, opsQuitarDeMeses, visibleEn } from '@/lib/bloques';
import { COLUMNAS_LIBRE, FILAS_LIBRE } from '@/lib/disposicion';
import { aplicar, aplicarVarias, inversa, type Operacion } from '@/lib/edicion/operaciones';
import { lugaresLibres, opsAgregarBloque, opsDuplicarBloque, opsInsertarBloque } from '@/lib/edicion/plantillas';
import { copiarDiapositiva, opsPegarDiapositiva } from '@/lib/edicion/portapapeles';
import { validarOperaciones, validarPresentacion } from '@/lib/edicion/validar';
import { altoEncabezado, ALTO_TITULO, filasDelTitulo, modoZona, rectDe, ubicacionEnOtraZona, ubicacionPie, ubicacionTitulo, zonaBloques } from '@/lib/encabezado';
import { opsEncabezado } from '@/lib/edicion/plantillas';
import type { Bloque, Presentacion } from '@/lib/tipos';
import { muestra } from './muestra';

/** Aplica y comprueba que deshacer deja todo como estaba. */
function aplicarYDeshacer(p: Presentacion, ops: Operacion[]): Presentacion {
  let actual = p;
  const vueltas: Operacion[][] = [];
  for (const op of ops) {
    vueltas.unshift(inversa(actual, op));
    actual = aplicar(actual, op);
  }
  expect(validarPresentacion(actual).ok).toBe(true);
  const deshecho = vueltas.flat().reduce(aplicar, actual);
  // La marca de cuadrícula fina queda puesta al deshacer (no cambia nada de lo que se ve).
  const sinMarca = (x: Presentacion) => ({ ...x, diapositivas: x.diapositivas.map(({ rejilla: _r, ...d }) => d) });
  expect(sinMarca(deshecho)).toEqual(sinMarca(p));
  return actual;
}

const bloque = (p: Presentacion, id: string) => p.diapositivas.flatMap((d) => d.bloques).find((b) => b.id === id) as Bloque;
const contenido = (p: Presentacion) => p.diapositivas.find((d) => d.tipo === 'contenido' && d.bloques.length > 0)!;

describe('zona del título', () => {
  it('línea, colores y alto: se validan, se aplican y se deshacen', () => {
    const p = muestra();
    const d = contenido(p);
    const op: Operacion = { op: 'diapositiva.encabezado', diapositiva: d.id, valor: { linea: '#2274C4', colorTitulo: '#241A20', alto: 120 } };
    expect(validarOperaciones([op]).ok).toBe(true);
    const p1 = aplicarYDeshacer(p, [op]);
    expect(p1.diapositivas.find((x) => x.id === d.id)!.encabezado).toEqual({ linea: '#2274C4', colorTitulo: '#241A20', alto: 120 });
    expect(validarOperaciones([{ ...op, valor: { linea: 'ninguna' } }]).ok).toBe(true);
    expect(validarOperaciones([{ ...op, valor: { linea: 'rojo' } }]).ok).toBe(false);
    expect(validarOperaciones([{ ...op, valor: { alto: 900 } }]).ok).toBe(false);
  });

  it('el alto es el mismo con o sin subtítulo y sigue al tamaño del título', () => {
    const p = muestra();
    const d = contenido(p);
    expect(altoEncabezado(d, p)).toBe(ALTO_TITULO);
    expect(altoEncabezado({ ...d, subtitulo: undefined }, p)).toBe(ALTO_TITULO);
    expect(altoEncabezado({ ...d, letra: 150 }, p)).toBe(Math.round(ALTO_TITULO * 1.5));
    expect(altoEncabezado({ ...d, encabezado: { alto: 100 } }, p)).toBe(100);
  });

  it('al abrirla, los bloques quedan donde estaban y pueden ir arriba', () => {
    const p = muestra();
    const d = contenido(p);
    const ops = opsEncabezado(p, d, { libre: true });
    const p1 = aplicarYDeshacer(p, ops);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    expect(d1.disposicion).toBe('libre');
    expect(d1.encabezado?.libre).toBe(true);
    // Lo que ocupaba el primer bloque, en px del lienzo, casi no cambia.
    const y = (u: { fila: number }, z: { arriba: number; alto: number }) => z.arriba + ((u.fila - 1) * (z.alto + 14)) / FILAS_LIBRE;
    const antes = zonaBloques(d, p, false);
    const despues = zonaBloques(d1, p1, true);
    expect(despues.arriba).toBeLessThan(antes.arriba);
    const u1 = d1.bloques[0].ubicacion!;
    expect(Math.abs(y(u1, despues) - y({ fila: 1 }, antes))).toBeLessThan(20);
    // Y al cerrarla vuelve a quedar como estaba.
    const p2 = opsEncabezado(p1, d1, { libre: false }).reduce(aplicar, p1);
    const d2 = p2.diapositivas.find((x) => x.id === d.id)!;
    expect(d2.encabezado).toBeUndefined();
    expect(d2.bloques[0].ubicacion!.fila).toBe(1);
  });

  it('con la zona abierta, lo que se inserta no va encima del título', () => {
    const p = muestra();
    const d = contenido(p);
    const p1 = opsEncabezado(p, d, { libre: true }).reduce(aplicar, p);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    const r = opsInsertarBloque(p1, d.id, 'texto')!;
    expect(r.bloque.ubicacion!.fila).toBeGreaterThan(filasDelTitulo(d1, p1));
  });

  it('pasar una ubicación de una zona a otra y volver da lo mismo', () => {
    const cerrada = { arriba: 152, alto: 498 };
    const abierta = { arriba: 46, alto: 604 };
    for (const u of [{ columna: 1, ancho: 48, fila: 1, alto: 32 }, { columna: 5, ancho: 10, fila: 9, alto: 12 }, { columna: 1, ancho: 20, fila: 29, alto: 4 }]) {
      const ida = ubicacionEnOtraZona(u, cerrada, abierta);
      expect(ida.fila).toBeGreaterThan(u.fila - 1);
      expect(ubicacionEnOtraZona(ida, abierta, cerrada)).toEqual(u);
    }
  });
});

describe('estilo de los bloques', () => {
  it('borde, esquinas, color del título y cuadros', () => {
    const p = muestra();
    const b = contenido(p).bloques[0];
    const op: Operacion = { op: 'bloque.estilo', bloque: b.id, valor: { colorTitulo: '#2274C4', borde: '#D4145A', grosor: 3, radio: 20, cuadros: { fondo: '#FCE8EF', borde: '#F4A9C3', radio: 16 } } };
    expect(validarOperaciones([op]).ok).toBe(true);
    const p1 = aplicarYDeshacer(p, [op]);
    expect(bloque(p1, b.id).estilo?.cuadros?.radio).toBe(16);
    expect(validarOperaciones([{ ...op, valor: { grosor: 30 } }]).ok).toBe(false);
  });

  it('el estilo se conserva al cambiar la configuración de un gráfico', () => {
    const p = muestra();
    const g = p.diapositivas.flatMap((d) => d.bloques).find((b) => b.tipo === 'grafico')!;
    if (g.tipo !== 'grafico') throw new Error();
    const p1 = aplicar(aplicar(p, { op: 'bloque.estilo', bloque: g.id, valor: { borde: '#D4145A' } }), { op: 'bloque.fijo', bloque: g.id, valor: true });
    const { id: _i, tipo: _t, ...config } = g;
    const p2 = aplicar(p1, { op: 'grafico.config', bloque: g.id, valor: { ...config, etiquetas: true } });
    expect(bloque(p2, g.id)).toMatchObject({ estilo: { borde: '#D4145A' }, fijo: true, etiquetas: true });
  });
});

describe('figuras', () => {
  it('se insertan detrás de todo y se configuran', () => {
    const p = muestra();
    const d = contenido(p);
    const r = opsInsertarBloque(p, d.id, 'figura')!;
    const p1 = aplicarYDeshacer(p, r.ops);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    expect(d1.bloques[0]).toMatchObject({ tipo: 'figura', forma: 'rectangulo' });
    const op: Operacion = { op: 'figura.config', bloque: r.bloque.id, valor: { forma: 'flecha', color: '#2274C4', grosor: 6, direccion: 'abajo' } };
    expect(validarOperaciones([op]).ok).toBe(true);
    const p2 = aplicarYDeshacer(p1, [op]);
    expect(bloque(p2, r.bloque.id)).toMatchObject({ forma: 'flecha', direccion: 'abajo', ubicacion: r.bloque.ubicacion });
  });
});

describe('grupos y fijos', () => {
  it('agrupar, fijar y mover juntos sin salirse', () => {
    const p = muestra();
    const d = contenido(p);
    const [a, b] = [d.bloques[0], d.bloques[1] ?? d.bloques[0]];
    const ops: Operacion[] = [
      { op: 'bloque.grupo', bloque: a.id, valor: 'g-abcd1234' },
      { op: 'bloque.grupo', bloque: b.id, valor: 'g-abcd1234' },
      { op: 'bloque.fijo', bloque: a.id, valor: true },
    ];
    expect(validarOperaciones(ops).ok).toBe(true);
    expect(validarOperaciones([{ op: 'bloque.grupo', bloque: a.id, valor: 'cualquiera' }]).ok).toBe(false);
    const p1 = aplicarYDeshacer(p, ops);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    expect(conSusGrupos(d1.bloques, [a.id])).toEqual(d1.bloques.filter((x) => x.grupo === 'g-abcd1234').map((x) => x.id));
    // Al duplicar, la copia queda suelta.
    const p2 = opsDuplicarBloque(p1, a.id).reduce(aplicar, p1);
    const copia = p2.diapositivas.find((x) => x.id === d.id)!.bloques.find((x) => !d1.bloques.some((y) => y.id === x.id))!;
    expect(copia.grupo).toBeUndefined();
    expect(copia.fijo).toBeUndefined();
  });

  it('mover juntos recorta el corrimiento para todos por igual', () => {
    const lugares = [{ columna: 1, ancho: 10, fila: 1, alto: 5 }, { columna: 40, ancho: 9, fila: 20, alto: 13 }];
    expect(moverJuntos(lugares, -5, 3)).toEqual([{ columna: 1, ancho: 10, fila: 1, alto: 5 }, { columna: 40, ancho: 9, fila: 20, alto: 13 }]);
    const r = moverJuntos([{ columna: 3, ancho: 10, fila: 4, alto: 5 }, { columna: 20, ancho: 9, fila: 10, alto: 10 }], -5, 30);
    expect(r[0]).toMatchObject({ columna: 1, fila: 4 + (FILAS_LIBRE - 19) });
    expect(r[1].columna + r[1].ancho - 1).toBeLessThanOrEqual(COLUMNAS_LIBRE);
    expect(r[1].fila + r[1].alto - 1).toBe(FILAS_LIBRE);
  });
});

describe('quitar bloques de algunos meses', () => {
  it('quitar de un mes, volver a ponerlo y quitar de todos', () => {
    const p = muestra();
    expect(p.periodos.length).toBeGreaterThan(2);
    const [m1, m2] = p.periodos;
    const b = contenido(p).bloques[0];
    const ops = opsQuitarDeMeses(p, [b], [m1]);
    expect(ops).toEqual([{ op: 'bloque.meses', bloque: b.id, ocultoEn: [m1] }]);
    const p1 = aplicarYDeshacer(p, ops);
    expect(visibleEn(bloque(p1, b.id), m1)).toBe(false);
    expect(visibleEn(bloque(p1, b.id), m2)).toBe(true);
    // Volver a ponerlo en ese mes.
    const p2 = aplicar(p1, opsMostrarEnMeses(bloque(p1, b.id), [m1]));
    expect(bloque(p2, b.id).ocultoEn).toBeUndefined();
    // Quitarlo de todos los meses lo borra.
    const todos = opsQuitarDeMeses(p1, [bloque(p1, b.id)], p.periodos.slice(1));
    expect(todos[0]).toEqual({ op: 'bloque.quitar', bloque: b.id });
    const p3 = aplicarYDeshacer(p1, todos);
    expect(p3.diapositivas.flatMap((d) => d.bloques).some((x) => x.id === b.id)).toBe(false);
  });

  it('un mes nuevo copiado de otro hereda lo quitado; quitar un mes se deshace', () => {
    const p = muestra();
    const ultimo = p.periodos.at(-1)!;
    const b = contenido(p).bloques[0];
    const p1 = aplicar(p, { op: 'bloque.meses', bloque: b.id, ocultoEn: [ultimo] });
    const p2 = aplicar(p1, { op: 'periodo.agregar', periodo: '2031-01', copiarDe: ultimo });
    expect(bloque(p2, b.id).ocultoEn).toEqual([ultimo, '2031-01']);
    aplicarYDeshacer(p1, [{ op: 'periodo.quitar', periodo: ultimo }]);
  });

  it('pasar a "igual en todos los meses" lo vuelve a mostrar en todos (y se deshace)', () => {
    const p = muestra();
    const d = contenido(p);
    const periodo = p.periodos.at(-1)!;
    const r = opsAgregarBloque(p, d.id, 'texto', 'nuevo', periodo)!;
    // Lo nuevo nace solo en el mes en que se crea.
    expect(r.bloque.ocultoEn).toEqual(p.periodos.filter((m) => m !== periodo));
    const p1 = r.ops.reduce(aplicar, p);
    const p2 = aplicarYDeshacer(p1, [{ op: 'porPeriodo', destino: { bloque: r.bloque.id }, valor: false, periodo }]);
    expect(bloque(p2, r.bloque.id).ocultoEn).toBeUndefined();
  });

  it('al pegar en otra presentación se lleva a sus meses', () => {
    const p = muestra();
    const d = contenido(p);
    const [m1, , m3] = p.periodos;
    const p1 = aplicarVarias(p, d.bloques.map((b): Operacion => ({ op: 'bloque.meses', bloque: b.id, ocultoEn: [m1, m3] }))).presentacion;
    const copia = copiarDiapositiva(p1, d.id, m3)!;
    // Destino con solo el primer mes y uno que no estaba: el que se ve recibe lo del mes copiado (quitado).
    const destino = { ...muestra(), periodos: [m1, '2031-05'] };
    destino.datos = Object.fromEntries(Object.entries(destino.datos).map(([k, c]) => [k, c.filasPorPeriodo ? { ...c, filasPorPeriodo: {} } : c]));
    destino.diapositivas = destino.diapositivas.map((x) => ({ ...x, bloques: [] }));
    const r = opsPegarDiapositiva(destino, copia, null, '2031-05');
    if ('error' in r) throw new Error(r.error);
    const pegada = (r.ops.find((o) => o.op === 'diapositiva.poner') as Extract<Operacion, { op: 'diapositiva.poner' }>).diapositiva;
    expect(pegada.bloques[0].ocultoEn).toEqual([m1, '2031-05']);
  });

  it('un mes que no está en la presentación no se acepta', () => {
    const p = muestra();
    const b = contenido(p).bloques[0];
    const malo = structuredClone(p);
    malo.diapositivas.find((d) => d.id === contenido(p).id)!.bloques[0].ocultoEn = ['2001-01'];
    expect(validarPresentacion(malo).ok).toBe(false);
    // Y la operación los filtra.
    expect(bloque(aplicar(p, { op: 'bloque.meses', bloque: b.id, ocultoEn: ['2001-01'] }), b.id).ocultoEn).toBeUndefined();
  });
});

describe('hoja libre (2026-12-17)', () => {
  const enPx = (u: { columna: number; ancho: number; fila: number; alto: number }, z: ReturnType<typeof zonaBloques>) => rectDe(u, z);

  it('al liberar la hoja nada se mueve y el título queda donde estaba', () => {
    const p = muestra();
    const d = contenido(p);
    const ops = opsEncabezado(p, d, { hoja: true });
    const p1 = aplicarYDeshacer(p, ops);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    expect(modoZona(d1)).toBe('hoja');
    expect(d1.encabezado?.ubicacion).toBeDefined();
    // Cada bloque, en px del lienzo, casi en el mismo lugar (menos de una casilla).
    const antes = zonaBloques(d, p);
    const despues = zonaBloques(d1, p1);
    expect(despues).toEqual({ izquierda: 14, arriba: 7, ancho: 1252, alto: 706 });
    const lugares = lugaresLibres(d);
    d1.bloques.forEach((b, i) => {
      const a = enPx(lugares[i], antes);
      const n = enPx(b.ubicacion!, despues);
      expect(Math.abs(a.izquierda - n.izquierda)).toBeLessThan(27);
      expect(Math.abs(a.arriba - n.arriba)).toBeLessThan(23);
      expect(Math.abs(a.ancho - n.ancho)).toBeLessThan(27);
    });
    // El título: arriba a la izquierda, a lo ancho.
    const t = enPx(d1.encabezado!.ubicacion!, despues);
    expect(Math.abs(t.arriba - 39)).toBeLessThan(23);
    expect(Math.abs(t.izquierda - 50)).toBeLessThan(27);
    // Y al volver a la normal, los bloques regresan y el título vuelve arriba.
    const p2 = opsEncabezado(p1, d1, { hoja: undefined }).reduce(aplicar, p1);
    const d2 = p2.diapositivas.find((x) => x.id === d.id)!;
    expect(modoZona(d2)).toBe('cerrada');
    expect(d2.encabezado).toBeUndefined();
    expect(d2.bloques.map((b) => b.ubicacion)).toEqual(lugares);
  });

  it('el título se mueve como un bloque y lo nuevo no va encima del título ni del pie', () => {
    const p = muestra();
    const d = contenido(p);
    const p1 = opsEncabezado(p, d, { hoja: true }).reduce(aplicar, p);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    const ubicacion = { columna: 20, ancho: 28, fila: 2, alto: 4 };
    const op: Operacion = { op: 'diapositiva.encabezado', diapositiva: d.id, valor: { ...d1.encabezado, ubicacion } };
    expect(validarOperaciones([op]).ok).toBe(true);
    const p2 = aplicarYDeshacer(p1, [op]);
    const d2 = p2.diapositivas.find((x) => x.id === d.id)!;
    expect(ubicacionTitulo(d2, p2)).toEqual(ubicacion);
    // Una diapositiva vacía: lo insertado evita el título y el pie.
    const vacia = { ...d2, bloques: [] };
    const p3 = { ...p2, diapositivas: p2.diapositivas.map((x) => (x.id === d.id ? vacia : x)) };
    const r = opsInsertarBloque(p3, d.id, 'texto')!;
    const u = r.bloque.ubicacion!;
    const pie = ubicacionPie(vacia, p3);
    const choca = (a: typeof u, b: typeof u) => a.columna < b.columna + b.ancho && b.columna < a.columna + a.ancho && a.fila < b.fila + b.alto && b.fila < a.fila + a.alto;
    expect(choca(u, ubicacion)).toBe(false);
    expect(choca(u, pie)).toBe(false);
  });

  it('pasar de título abierto a hoja libre y volver', () => {
    const p = muestra();
    const d = contenido(p);
    const p1 = opsEncabezado(p, d, { libre: true }).reduce(aplicar, p);
    const d1 = p1.diapositivas.find((x) => x.id === d.id)!;
    const p2 = aplicarYDeshacer(p1, opsEncabezado(p1, d1, { libre: undefined, hoja: true }));
    const d2 = p2.diapositivas.find((x) => x.id === d.id)!;
    expect(modoZona(d2)).toBe('hoja');
    const p3 = opsEncabezado(p2, d2, { libre: true, hoja: undefined }).reduce(aplicar, p2);
    const d3 = p3.diapositivas.find((x) => x.id === d.id)!;
    expect(modoZona(d3)).toBe('abierta');
    expect(d3.encabezado?.ubicacion).toBeUndefined();
    expect(d3.bloques.map((b) => b.ubicacion)).toEqual(d1.bloques.map((b) => b.ubicacion));
  });
});
