import { describe, expect, it } from 'vitest';
import {
  ajustarFilas, buscarColumnaDeMes, emparejarColumnas, escribirConEstilo, estiloDeEtiquetas, factorDeEscala, fechaDeTexto, palabras, parecido, recortarDatos,
} from '@/lib/excel/ajuste';
import type { Celda } from '@/lib/excel/leer';
import type { ColumnaArchivo, TipoPropuesto } from '@/lib/excel/tabla';
import type { Columna, Fila } from '@/lib/tipos';

const col = (clave: string, nombre: string, tipo: Columna['tipo'] = 'numero'): Columna => ({ clave, nombre, tipo });
const archivo = (...nombres: string[]): ColumnaArchivo[] => nombres.map((encabezado, indice) => ({ indice, encabezado, posicion: String.fromCharCode(65 + indice) }));
const tipos = (...t: TipoPropuesto['tipo'][]) => new Map(t.map((tipo, i) => [i, { tipo }]));
const s = (v: string): Celda => ({ t: 's', v });
const n = (v: number): Celda => ({ t: 'n', v });

describe('emparejar columnas', () => {
  it('palabras: sin tildes, plurales, sinónimos y símbolos', () => {
    expect(palabras('# Desembolsos')).toEqual(['numero', 'desembolso']);
    expect(palabras('$ Desembolsos')).toEqual(['monto', 'desembolso']);
    expect(palabras('disbursements_num')).toEqual(['desembolso', 'numero']);
    expect(palabras('Tasa Prom. sector (EA).')).toEqual(['tasa', 'promedio', 'sector']);
    expect(palabras('Vivienda No VIS')).toEqual(['vivienda', 'no', 'vis']);
  });

  it('benchmark: los encabezados en inglés del archivo original', () => {
    const columnas = [col('entidad', 'Entidad', 'texto'), col('desembolsos', '# Desembolsos'), col('monto', '$ Desembolsos', 'moneda'), col('tpp', 'TPP', 'porcentaje')];
    const r = emparejarColumnas(columnas, archivo('entity', 'disbursements_num', 'amount', 'tpp'), tipos('texto', 'numero', 'numero', 'numero'));
    expect(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.indice]))).toEqual({ entidad: 0, desembolsos: 1, monto: 2, tpp: 3 });
  });

  it('columnas en otro orden, con mayúsculas, palabras de más y unidades', () => {
    const columnas = [col('mes', 'Mes', 'texto'), col('consumo', 'CONSUMO', 'moneda'), col('tarjeta', 'TARJETA', 'moneda'), col('vivienda', 'VIVIENDA', 'moneda'), col('total', 'Total', 'moneda')];
    const r = emparejarColumnas(columnas, archivo('Total general (millones)', 'Fecha de corte', 'Tarjetas de crédito', 'Créditos de vivienda', 'Consumo'), tipos('moneda', 'texto', 'moneda', 'moneda', 'moneda'));
    expect(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.indice]))).toEqual({ mes: 1, consumo: 4, tarjeta: 2, vivienda: 3, total: 0 });
  });

  it('repetidas en orden ("Tasa", "Tasa (2)") y lo recordado manda', () => {
    const columnas = [col('a', 'Tasa', 'porcentaje'), col('b', 'Tasa', 'porcentaje'), col('c', 'Tasa', 'porcentaje')];
    const r = emparejarColumnas(columnas, archivo('Tasa', 'Tasa (2)', 'Tasa (3)'), tipos('porcentaje', 'porcentaje', 'porcentaje'));
    expect([r.a.indice, r.b.indice, r.c.indice]).toEqual([0, 1, 2]);
    const recordada = emparejarColumnas(columnas, archivo('Tasa', 'Tasa (2)', 'Tasa (3)'), tipos('porcentaje', 'porcentaje', 'porcentaje'), [{ clave: 'c', encabezado: 'Tasa (3)' }]);
    expect(recordada.c).toMatchObject({ indice: 2, como: 'recordada' });
    expect([recordada.a.indice, recordada.b.indice]).toEqual([0, 1]);
  });

  it('sin nombres parecidos: por posición si el tipo calza; texto no va a una numérica', () => {
    const columnas = [col('x', 'Periodo', 'texto'), col('y', 'Margen', 'porcentaje')];
    const r = emparejarColumnas(columnas, archivo('A1', 'B1'), tipos('texto', 'numero'));
    expect(r.x).toMatchObject({ indice: 0, como: 'posicion' });
    expect(r.y).toMatchObject({ indice: 1, como: 'posicion' });
    expect(parecido(col('t', 'TPP'), 'Entidad')).toBeLessThan(0.5);
  });
});

describe('fechas', () => {
  it('lee los formatos de los reportes', () => {
    expect(fechaDeTexto('oct-26')).toEqual({ anio: 2026, mes: 10 });
    expect(fechaDeTexto('Octubre de 2026')).toEqual({ anio: 2026, mes: 10 });
    expect(fechaDeTexto('31/10/2026')).toEqual({ anio: 2026, mes: 10, dia: 31 });
    expect(fechaDeTexto('2026-10')).toEqual({ anio: 2026, mes: 10 });
    expect(fechaDeTexto('Sept. 2025')).toEqual({ anio: 2025, mes: 9 });
    expect(fechaDeTexto('Diciembre')).toEqual({ mes: 12 });
    expect(fechaDeTexto('2024')).toEqual({ anio: 2024 });
    expect(fechaDeTexto('Bancolombia')).toBeNull();
    expect(fechaDeTexto('16 entidades')).toBeNull();
  });

  it('estilo del eje: el que más se repite', () => {
    const estilo = estiloDeEtiquetas(['dic-24', 'ene-25', 'feb-25', 'Ago-26']);
    expect(estilo && escribirConEstilo({ anio: 2026, mes: 11 }, estilo)).toBe('nov-26');
    const largo = estiloDeEtiquetas(['Septiembre 2026', 'Octubre 2026']);
    expect(largo && escribirConEstilo({ anio: 2026, mes: 11 }, largo)).toBe('Noviembre 2026');
    expect(estiloDeEtiquetas(['Bancolombia', 'Davivienda'])).toBeNull();
  });
});

describe('escala', () => {
  it('porcentajes como fracción, montos en pesos y cambios reales', () => {
    expect(factorDeEscala([0.145, 0.139], [14.2, 13.8])).toBe(100);
    expect(factorDeEscala([1_386_000_000, 2_100_000_000], [1386, 2100])).toBe(1e-6);
    expect(factorDeEscala([15.1, 14.9], [14.2, 13.8])).toBeNull();
    expect(factorDeEscala([30, 31], [14, 13])).toBeNull();
  });
});

describe('recortar y ajustar', () => {
  const columnas = [col('entidad', 'Entidad', 'texto'), col('desembolsos', '# Desembolsos'), col('tpp', 'TPP', 'porcentaje')];

  it('un reporte con dos meses: solo las filas del mes que se carga (no el doble)', () => {
    const cols = archivo('Mes', 'Entidad', '# Desembolsos', 'TPP');
    const datos: Celda[][] = [
      [s('Septiembre 2026'), s('Bancolombia'), n(10), n(14.1)],
      [s('Septiembre 2026'), s('PRESENTE'), n(5), n(13.2)],
      [s('Octubre 2026'), s('Bancolombia'), n(12), n(14.3)],
      [s('Octubre 2026'), s('PRESENTE'), n(7), n(13.5)],
    ];
    const r = recortarDatos({ datos, archivo: cols, usadas: new Set([1, 2, 3]), periodo: '2026-10' });
    expect(r.datos).toHaveLength(2);
    expect(r.datos[0][1]).toEqual(s('Bancolombia'));
    expect(r.notas[0]).toMatch(/solo las 2 filas de Octubre 2026/);
    // Meses sin año ("Octubre"): valen para el año que se carga.
    const sinAnio = datos.map((f) => [s(f[0]!.t === 's' ? (f[0]!.v as string).split(' ')[0] : ''), ...f.slice(1)]);
    expect(recortarDatos({ datos: sinAnio, archivo: cols, usadas: new Set([1, 2, 3]), periodo: '2026-10' }).datos).toHaveLength(2);
    // Sin el mes que se carga: el más reciente, avisando.
    const r2 = recortarDatos({ datos, archivo: cols, usadas: new Set([1, 2, 3]), periodo: '2026-11' });
    expect(r2.datos).toHaveLength(2);
    expect(r2.mesUsado).toBe('2026-10');
  });

  it('otra tabla debajo con los mismos encabezados: se corta', () => {
    const cols = archivo('Entidad', '# Desembolsos', 'TPP');
    const datos: Celda[][] = [[s('A'), n(1), n(2)], [s('B'), n(3), n(4)], [s('Entidad'), s('# Desembolsos'), s('TPP')], [s('A'), n(9), n(9)]];
    expect(recortarDatos({ datos, archivo: cols, usadas: new Set([0, 1, 2]), periodo: null }).datos).toHaveLength(2);
  });

  it('quita repetidas y totales nuevos, ajusta la escala', () => {
    const referencia: Fila[] = [{ entidad: 'Bancolombia', desembolsos: 10, tpp: 14.1 }, { entidad: 'PRESENTE', desembolsos: 5, tpp: 13.2 }];
    const entradas = [
      { entidad: 'Bancolombia', desembolsos: 12, tpp: 0.143 },
      { entidad: 'PRESENTE', desembolsos: 7, tpp: 0.135 },
      { entidad: 'Bancolombia', desembolsos: 12, tpp: 0.143 },
      { entidad: 'Total general', desembolsos: 19, tpp: 0.14 },
    ].map((fila) => ({ fila, problemas: [] }));
    const r = ajustarFilas({ columnas, entradas, referencia, existentes: referencia, combinar: false });
    expect(r.entradas.map((e) => e.fila)).toEqual([{ entidad: 'Bancolombia', desembolsos: 12, tpp: 14.3 }, { entidad: 'PRESENTE', desembolsos: 7, tpp: 13.5 }]);
    expect(r.notas.join(' ')).toMatch(/totales/);
    expect(r.notas.join(' ')).toMatch(/repetida/);
    expect(r.notas.join(' ')).toMatch(/multiplicaron por 100/);
  });

  it('serie de tiempo: combina, mismo estilo de fecha y mismo orden', () => {
    const cols = [col('mes', 'Mes', 'texto'), col('consumo', 'Consumo', 'moneda')];
    const existentes: Fila[] = [{ mes: 'ago-26', consumo: 100 }, { mes: 'sep-26', consumo: 110 }];
    const entradas = [{ mes: '2026-10-31', consumo: 125 }, { mes: 'Septiembre 2026', consumo: 111 }].map((fila) => ({ fila, problemas: [] }));
    const r = ajustarFilas({ columnas: cols, entradas, referencia: existentes, existentes, combinar: true });
    expect(r.entradas.map((e) => e.fila)).toEqual([{ mes: 'ago-26', consumo: 100 }, { mes: 'sep-26', consumo: 111 }, { mes: 'oct-26', consumo: 125 }]);
    // Sin combinar: reemplaza, pero igual queda en orden.
    const r2 = ajustarFilas({ columnas: cols, entradas, referencia: existentes, existentes, combinar: false });
    expect(r2.entradas.map((e) => e.fila.mes)).toEqual(['sep-26', 'oct-26']);
  });

  it('busca la columna del mes solo si trae más de un mes', () => {
    const cols = archivo('Corte', 'Valor');
    expect(buscarColumnaDeMes([[s('oct-26'), n(1)], [s('oct-26'), n(2)]], cols)).toBeNull();
    expect(buscarColumnaDeMes([[s('sep-26'), n(1)], [s('oct-26'), n(2)]], cols)?.meses).toEqual(['2026-09', '2026-10']);
  });
});
