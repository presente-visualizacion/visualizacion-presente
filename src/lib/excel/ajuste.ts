// "Ajustar al formato actual" (2026-12-11): que un Excel con otro formato
// entre igual que lo que ya tiene la presentación. Ver "Excel: subir y
// descargar (2026-12-11)" en PLAN.md.
//
// - Emparejar columnas por nombre parecido (sin tildes, mayúsculas, orden ni
//   palabras de más; con sinónimos y en inglés), por la clave o por posición.
// - Si el archivo trae varios meses, quedarse con las filas del mes que se
//   carga (lo que hacía que quedaran "el doble de filas").
// - Cortar donde empieza otra tabla (encabezados repetidos) y quitar filas
//   repetidas y de totales que antes no estaban.
// - Llevar los números a la escala de antes (0,145 → 14,5 %; pesos → millones).
// - En series de tiempo: fechas con el mismo estilo ("oct-26"), mismo orden y,
//   si se elige, combinar con lo que ya había en vez de reemplazar.
//
// Sin React: se prueba en pruebas/excel-ajuste.prueba.ts.

import type { Columna, Fila, IdPeriodo, TipoColumna } from '../tipos';
import type { Celda } from './leer';
import { columnasDelArchivo, normalizar, redondear, type ColumnaArchivo, type Orientacion, type TipoPropuesto } from './tabla';

// ---------------------------------------------------------------------------
// Palabras y parecido de nombres

/** Palabras que no ayudan a distinguir una columna de otra. */
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'y', 'por', 'a', 'al', 'e', 'o', 'con', 'para', 'the', 'of', 'and', 'in', 'ea', 'efectiva', 'anual', 'nominal', 'cop', 'millones', 'miles', 'mm', 'mill', 'pesos', 'col']);

/** Sinónimos (también en inglés) llevados a una sola palabra. */
const SINONIMOS: Record<string, string> = {
  mes: 'periodo', meses: 'periodo', month: 'periodo', months: 'periodo', periodo: 'periodo', periodos: 'periodo', period: 'periodo',
  fecha: 'periodo', fechas: 'periodo', date: 'periodo', corte: 'periodo', dia: 'periodo',
  ano: 'anio', anos: 'anio', anio: 'anio', year: 'anio', years: 'anio', vigencia: 'anio',
  entidad: 'entidad', entidades: 'entidad', entity: 'entidad', entities: 'entidad', banco: 'entidad', bancos: 'entidad', institucion: 'entidad', instituciones: 'entidad', bank: 'entidad', nombre: 'entidad', name: 'entidad',
  monto: 'monto', montos: 'monto', amount: 'monto', amounts: 'monto', valor: 'monto', valores: 'monto', value: 'monto', importe: 'monto', vlr: 'monto',
  desembolso: 'desembolso', desembolsos: 'desembolso', disbursement: 'desembolso', disbursements: 'desembolso', colocacion: 'desembolso', colocaciones: 'desembolso',
  numero: 'numero', num: 'numero', nro: 'numero', cantidad: 'numero', cant: 'numero', count: 'numero', number: 'numero', qty: 'numero',
  tasa: 'tasa', tasas: 'tasa', rate: 'tasa', rates: 'tasa', interes: 'tasa', tpp: 'tasa', tir: 'tasa',
  consumo: 'consumo', consumption: 'consumo', consumer: 'consumo', libranza: 'libranza', libre: 'libre', inversion: 'inversion',
  vivienda: 'vivienda', housing: 'vivienda', hipotecario: 'vivienda', hipotecaria: 'vivienda', mortgage: 'vivienda',
  tarjeta: 'tarjeta', tarjetas: 'tarjeta', card: 'tarjeta', cards: 'tarjeta', tc: 'tarjeta',
  rotativo: 'rotativo', rotativos: 'rotativo', revolving: 'rotativo',
  saldo: 'saldo', saldos: 'saldo', balance: 'saldo', balances: 'saldo',
  ahorro: 'ahorro', ahorros: 'ahorro', saving: 'ahorro', savings: 'ahorro',
  captacion: 'captacion', captaciones: 'captacion', deposits: 'captacion',
  costo: 'costo', costos: 'costo', cost: 'costo', costs: 'costo',
  promedio: 'promedio', prom: 'promedio', avg: 'promedio', average: 'promedio', mean: 'promedio',
  variacion: 'variacion', var: 'variacion', change: 'variacion', diferencia: 'variacion', dif: 'variacion',
  posicion: 'posicion', pos: 'posicion', ranking: 'posicion', puesto: 'posicion',
  producto: 'producto', productos: 'producto', product: 'producto', products: 'producto', linea: 'producto', lineas: 'producto',
  inflacion: 'inflacion', inflation: 'inflacion', ipc: 'ipc', cpi: 'ipc',
  usura: 'usura', plazo: 'plazo', term: 'plazo', dias: 'dias', days: 'dias',
  seccion: 'seccion', segmento: 'segmento', segment: 'segmento', categoria: 'seccion', category: 'seccion',
  total: 'total', totales: 'total', general: 'total',
};

/** Palabras de un nombre: "TPP Consumo (EA)" → ["tpp", "consumo"]. */
export function palabras(texto: string): string[] {
  const t = normalizar(texto
    .replace(/([a-z])([A-Z])/g, '$1 $2') // futuroCredito → futuro Credito
    .replace(/\s\(\d+\)$/, '') // "Tasa (2)": la marca de repetida no es parte del nombre
    .replace(/#/g, ' numero ')
    .replace(/\$/g, ' monto ')
    .replace(/\bn[°º]\s*/gi, ' numero ')
    .replace(/\bnro\.?\s*/gi, ' numero '));
  const salida: string[] = [];
  for (const crudo of t.split(/[^a-z0-9ñ]+/)) {
    if (!crudo || VACIAS.has(crudo)) continue;
    let p = SINONIMOS[crudo];
    if (!p && crudo.length > 4 && crudo.endsWith('es') && SINONIMOS[crudo.slice(0, -2)]) p = SINONIMOS[crudo.slice(0, -2)];
    if (!p && crudo.length > 3 && crudo.endsWith('s') && SINONIMOS[crudo.slice(0, -1)]) p = SINONIMOS[crudo.slice(0, -1)];
    if (!p && crudo.length > 4 && crudo.endsWith('s')) p = crudo.slice(0, -1);
    salida.push(p ?? crudo);
  }
  return [...new Set(salida)];
}

function trigramas(texto: string): Set<string> {
  const t = ` ${normalizar(texto).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const s = new Set<string>();
  for (let i = 0; i < t.length - 2; i++) s.add(t.slice(i, i + 3));
  return s;
}

function dice<T>(a: Set<T> | T[], b: Set<T> | T[]): number {
  const A = a instanceof Set ? a : new Set(a);
  const B = b instanceof Set ? b : new Set(b);
  if (!A.size || !B.size) return 0;
  let comunes = 0;
  for (const x of A) if (B.has(x)) comunes++;
  return (2 * comunes) / (A.size + B.size);
}

/** Qué tan parecido es un encabezado del archivo a una columna: de 0 a 1. */
export function parecido(columna: Columna, encabezado: string): number {
  const limpio = encabezado.replace(/\s\(\d+\)$/, '');
  const nombres = [columna.nombre, columna.unidad ? `${columna.nombre} (${columna.unidad})` : '', columna.clave].filter(Boolean);
  if (nombres.some((n) => normalizar(n) === normalizar(limpio))) return 1;
  const p = palabras(limpio);
  let mejor = 0;
  for (const n of nombres) {
    const q = palabras(n);
    mejor = Math.max(mejor, dice(p, q), 0.8 * dice(trigramas(n), trigramas(limpio)));
    // Todas las palabras de uno están en el otro ("Consumo" y "TPP Consumo").
    if (p.length && q.length && (p.every((x) => q.includes(x)) || q.every((x) => p.includes(x)))) mejor = Math.max(mejor, 0.75);
  }
  return Math.min(mejor, 0.99);
}

const esNum = (t: TipoColumna) => t !== 'texto';

/** Cuánto pesa que los tipos no coincidan (texto en una columna numérica, etc.). */
function factorTipo(columna: Columna, propuesto: TipoPropuesto | undefined): number {
  if (!propuesto) return 1;
  if (esNum(columna.tipo) && !esNum(propuesto.tipo)) return 0.3;
  if (!esNum(columna.tipo) && esNum(propuesto.tipo)) return propuesto.fechas ? 1 : 0.6;
  if (columna.tipo === propuesto.tipo) return 1.05;
  return 1;
}

/** Cómo se encontró una columna, para decirlo en la ventana. */
export type ComoSeEncontro = 'recordada' | 'igual' | 'parecida' | 'posicion';

export interface Emparejada {
  indice: number | null;
  como?: ComoSeEncontro;
  puntaje: number;
}

const UMBRAL = 0.5;

/**
 * De qué columna del archivo sale cada columna del conjunto. Primero lo
 * recordado de la última carga; después el nombre más parecido (cada columna
 * del archivo se usa una vez); al final, si hace falta, la misma posición.
 */
export function emparejarColumnas(
  columnas: Columna[],
  archivo: ColumnaArchivo[],
  propuestos: Map<number, TipoPropuesto>,
  recordadas: { clave: string; encabezado: string }[] = [],
  posicion = true,
): Record<string, Emparejada> {
  const resultado: Record<string, Emparejada> = {};
  const usadas = new Set<number>();
  for (const c of columnas) resultado[c.clave] = { indice: null, puntaje: 0 };

  for (const r of recordadas) {
    const c = columnas.find((x) => x.clave === r.clave);
    const a = archivo.find((x) => normalizar(x.encabezado) === normalizar(r.encabezado));
    if (c && a && !usadas.has(a.indice)) {
      resultado[c.clave] = { indice: a.indice, como: 'recordada', puntaje: 1 };
      usadas.add(a.indice);
    }
  }

  // Repetidas ("Tasa", "Tasa (2)"...): la segunda del conjunto con la segunda del archivo.
  const vez = (nombre: string, lista: string[], i: number) => lista.slice(0, i + 1).filter((n) => normalizar(n) === normalizar(nombre)).length;
  const nombresConjunto = columnas.map((c) => c.nombre);
  const pares: { c: Columna; a: ColumnaArchivo; p: number }[] = [];
  columnas.forEach((c, i) => {
    if (resultado[c.clave].indice !== null) return;
    const vezC = vez(c.nombre, nombresConjunto, i);
    for (const a of archivo) {
      if (usadas.has(a.indice)) continue;
      let p = parecido(c, a.encabezado) * factorTipo(c, propuestos.get(a.indice));
      const vezA = Number(/\((\d+)\)$/.exec(a.encabezado)?.[1] ?? 1);
      if (vezA === vezC) p += 0.02;
      if (p >= UMBRAL) pares.push({ c, a, p });
    }
  });
  pares.sort((x, y) => y.p - x.p);
  for (const { c, a, p } of pares) {
    if (resultado[c.clave].indice !== null || usadas.has(a.indice)) continue;
    resultado[c.clave] = { indice: a.indice, como: p >= 0.98 ? 'igual' : 'parecida', puntaje: Math.min(1, p) };
    usadas.add(a.indice);
  }

  if (posicion) {
    // Mismas columnas en el mismo orden pero con otros nombres: por posición,
    // si el tipo calza. La primera columna de texto (el eje) también.
    columnas.forEach((c, i) => {
      if (resultado[c.clave].indice !== null) return;
      const a = archivo[i];
      if (!a || usadas.has(a.indice)) return;
      const tipo = propuestos.get(a.indice);
      if (tipo && esNum(c.tipo) !== (esNum(tipo.tipo) && !tipo.fechas)) return;
      resultado[c.clave] = { indice: a.indice, como: 'posicion', puntaje: 0.4 };
      usadas.add(a.indice);
    });
  }
  return resultado;
}

/**
 * Fila (o columna) de encabezados donde mejor calzan las columnas del
 * conjunto, entre las primeras 50. Si ninguna calza, `propuesta`.
 */
export function ubicarEncabezados(rejilla: Celda[][], columnas: Columna[], recordados: string[], propuesta: number, orientacion: Orientacion = 'filas'): number {
  const puntaje = (fila: number) => {
    const archivo = columnasDelArchivo(rejilla, fila, orientacion);
    if (!archivo.length) return 0;
    let total = 0;
    for (const c of columnas) total += Math.max(0, ...archivo.map((a) => parecido(c, a.encabezado)));
    for (const r of recordados) if (archivo.some((a) => normalizar(a.encabezado) === normalizar(r))) total += 1;
    return total;
  };
  let mejor = propuesta;
  let mas = puntaje(propuesta);
  for (let i = 1; i <= Math.min(rejilla.length, 50); i++) {
    if (i === propuesta) continue;
    const p = puntaje(i);
    if (p > mas + 0.5) {
      mas = p;
      mejor = i;
    }
  }
  return mejor;
}

// ---------------------------------------------------------------------------
// Meses y fechas

const NOMBRES_MES: Record<string, number> = {
  enero: 1, ene: 1, january: 1, jan: 1,
  febrero: 2, feb: 2, fev: 2, february: 2,
  marzo: 3, mar: 3, march: 3,
  abril: 4, abr: 4, april: 4, apr: 4,
  mayo: 5, may: 5,
  junio: 6, jun: 6, june: 6,
  julio: 7, jul: 7, july: 7,
  agosto: 8, ago: 8, august: 8, aug: 8,
  septiembre: 9, setiembre: 9, sep: 9, sept: 9, set: 9, september: 9,
  octubre: 10, oct: 10, october: 10,
  noviembre: 11, nov: 11, november: 11,
  diciembre: 12, dic: 12, december: 12, dec: 12,
};

/** Fecha de un texto o una celda: año, mes y día cuando los tiene. */
export interface FechaLeida {
  anio?: number;
  mes?: number;
  dia?: number;
}

const anioCompleto = (a: number) => (a < 100 ? 2000 + a : a);

/** "oct-26", "Octubre 2026", "octubre de 2026", "2026-10", "31/10/2026", "10/2026", "Octubre", "2026". */
export function fechaDeTexto(texto: string): FechaLeida | null {
  const t = normalizar(texto).replace(/\.$/, '');
  if (!t || t.length > 40) return null;
  let m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[t ].*)?$/.exec(t);
  if (m) return valida({ anio: +m[1], mes: +m[2], dia: m[3] ? +m[3] : undefined });
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (m) return valida({ anio: anioCompleto(+m[3]), mes: +m[2], dia: +m[1] });
  m = /^(\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return valida({ anio: +m[2], mes: +m[1] });
  m = /^([a-z]+)\.?(?:\s*de\s*|\s*[-/ ]\s*|\s*)'?(\d{2}|\d{4})$/.exec(t);
  if (m && NOMBRES_MES[m[1]]) return { anio: anioCompleto(+m[2]), mes: NOMBRES_MES[m[1]] };
  m = /^(\d{4})\s*[-/ ]\s*([a-z]+)$/.exec(t);
  if (m && NOMBRES_MES[m[2]]) return { anio: +m[1], mes: NOMBRES_MES[m[2]] };
  if (NOMBRES_MES[t]) return { mes: NOMBRES_MES[t] };
  m = /^(19|20)(\d{2})$/.exec(t);
  if (m) return { anio: +t };
  return null;
}

function valida(f: FechaLeida): FechaLeida | null {
  if (f.mes !== undefined && (f.mes < 1 || f.mes > 12)) return null;
  if (f.dia !== undefined && (f.dia < 1 || f.dia > 31)) return null;
  return f;
}

export function fechaDeCelda(celda: Celda): FechaLeida | null {
  if (!celda) return null;
  if (celda.t === 'd') return fechaDeTexto(celda.v.slice(0, 10));
  if (celda.t === 's') return fechaDeTexto(celda.v);
  return null;
}

/** "2026-10" si la fecha tiene año y mes. */
export const periodoDeFecha = (f: FechaLeida | null): IdPeriodo | null => (f?.anio && f.mes ? `${f.anio}-${String(f.mes).padStart(2, '0')}` : null);

/** Número para ordenar fechas: año, mes y día. */
const ordenDe = (f: FechaLeida) => (f.anio ?? 0) * 10000 + (f.mes ?? 0) * 100 + (f.dia ?? 0);

export interface ColumnaDeMes {
  indice: number;
  /** Fecha de cada fila de datos (null si no se entendió). */
  fechas: (FechaLeida | null)[];
  /** Meses distintos que trae, del más antiguo al más reciente. */
  meses: string[];
}

/**
 * Columna del archivo que dice de qué mes es cada fila ("Mes", "Periodo",
 * "Fecha de corte"...): casi todo son fechas o meses y hay más de uno.
 */
export function buscarColumnaDeMes(datos: Celda[][], archivo: ColumnaArchivo[], excluir: Set<number> = new Set()): ColumnaDeMes | null {
  let mejor: (ColumnaDeMes & { puntaje: number }) | null = null;
  for (const a of archivo) {
    if (excluir.has(a.indice)) continue;
    const celdas = datos.map((f) => f[a.indice] ?? null);
    const llenas = celdas.filter((c) => c !== null);
    if (llenas.length < 2) continue;
    const fechas = celdas.map(fechaDeCelda);
    const entendidas = fechas.filter((f) => f && f.mes);
    if (entendidas.length < llenas.length * 0.8) continue;
    const meses = [...new Set(entendidas.map((f) => (f!.anio ? periodoDeFecha(f)! : `m${f!.mes}`)))];
    if (meses.length < 2) continue;
    meses.sort((x, y) => mesOrden(x) - mesOrden(y));
    const puntaje = entendidas.length + (palabras(a.encabezado).includes('periodo') ? 1000 : 0);
    if (!mejor || puntaje > mejor.puntaje) mejor = { indice: a.indice, fechas, meses, puntaje };
  }
  if (!mejor) return null;
  const { puntaje: _p, ...columna } = mejor;
  return columna;
}

const mesOrden = (m: string) => (m.startsWith('m') ? Number(m.slice(1)) : Number(m.replace('-', '')));

/** ¿Esa fecha es de ese mes? Un mes sin año ("Octubre") vale para cualquier año. */
export function esDelMes(f: FechaLeida | null, periodo: IdPeriodo): boolean {
  if (!f?.mes) return false;
  const [anio, mes] = periodo.split('-').map(Number);
  return f.mes === mes && (f.anio === undefined || f.anio === anio);
}

/** Nombre corto de un mes del archivo ("2026-10" o "m10"). */
export function nombreMesArchivo(m: string): string {
  const nombres = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  if (m.startsWith('m')) return nombres[Number(m.slice(1)) - 1];
  const [a, n] = m.split('-').map(Number);
  return `${nombres[n - 1]} ${a}`;
}

// ---------------------------------------------------------------------------
// Estilo de las fechas del eje

type Estilo =
  | { tipo: 'mesCorto'; may: 'min' | 'cap' | 'mayus'; sep: string; anio: 2 | 4 }
  | { tipo: 'mesLargo'; may: 'min' | 'cap'; anio: 2 | 4; de: boolean }
  | { tipo: 'iso'; dia: boolean }
  | { tipo: 'diaMesAnio' }
  | { tipo: 'anio' };

const CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function estiloDe(texto: string): Estilo | null {
  const t = texto.trim();
  let m = /^([A-Za-zÁÉÍÓÚáéíóú]{3,4})\.?([-/ ]?)'?(\d{2}|\d{4})$/.exec(t);
  if (m && NOMBRES_MES[normalizar(m[1])]) {
    const may = m[1] === m[1].toUpperCase() ? 'mayus' : m[1][0] === m[1][0].toUpperCase() ? 'cap' : 'min';
    return { tipo: 'mesCorto', may, sep: m[2], anio: m[3].length === 2 ? 2 : 4 };
  }
  m = /^([A-Za-zÁÉÍÓÚáéíóú]{5,})(\s+de)?\s+(\d{2}|\d{4})$/.exec(t);
  if (m && NOMBRES_MES[normalizar(m[1])]) return { tipo: 'mesLargo', may: m[1][0] === m[1][0].toUpperCase() ? 'cap' : 'min', anio: m[3].length === 2 ? 2 : 4, de: Boolean(m[2]) };
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return { tipo: 'iso', dia: true };
  if (/^\d{4}-\d{2}$/.test(t)) return { tipo: 'iso', dia: false };
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)) return { tipo: 'diaMesAnio' };
  if (/^(19|20)\d{2}$/.test(t)) return { tipo: 'anio' };
  return null;
}

/** El estilo que más se repite en las fechas que ya tiene el eje (null si no son fechas). */
export function estiloDeEtiquetas(etiquetas: string[]): Estilo | null {
  const conteo = new Map<string, { estilo: Estilo; n: number }>();
  let fechas = 0;
  for (const e of etiquetas) {
    const estilo = estiloDe(e);
    if (!estilo) continue;
    fechas++;
    const clave = JSON.stringify(estilo);
    conteo.set(clave, { estilo, n: (conteo.get(clave)?.n ?? 0) + 1 });
  }
  if (!fechas || fechas < etiquetas.length * 0.8) return null;
  return [...conteo.values()].sort((a, b) => b.n - a.n)[0].estilo;
}

const mayusculas = (s: string, may: 'min' | 'cap' | 'mayus') => (may === 'min' ? s : may === 'mayus' ? s.toUpperCase() : s[0].toUpperCase() + s.slice(1));

/** Escribe una fecha con el estilo del eje. Si al estilo le falta algo (el año), null. */
export function escribirConEstilo(f: FechaLeida, estilo: Estilo): string | null {
  if (estilo.tipo === 'anio') return f.anio ? String(f.anio) : null;
  if (!f.anio || !f.mes) return null;
  const anio = (n: 2 | 4) => (n === 2 ? String(f.anio! % 100).padStart(2, '0') : String(f.anio));
  switch (estilo.tipo) {
    case 'mesCorto': return `${mayusculas(CORTOS[f.mes - 1], estilo.may)}${estilo.sep}${anio(estilo.anio)}`;
    case 'mesLargo': return `${mayusculas(LARGOS[f.mes - 1], estilo.may)}${estilo.de ? ' de' : ''} ${anio(estilo.anio)}`;
    case 'iso': {
      const base = `${f.anio}-${String(f.mes).padStart(2, '0')}`;
      if (!estilo.dia) return base;
      const dia = f.dia ?? new Date(Date.UTC(f.anio, f.mes, 0)).getUTCDate();
      return `${base}-${String(dia).padStart(2, '0')}`;
    }
    case 'diaMesAnio': {
      const dia = f.dia ?? new Date(Date.UTC(f.anio, f.mes, 0)).getUTCDate();
      return `${String(dia).padStart(2, '0')}/${String(f.mes).padStart(2, '0')}/${f.anio}`;
    }
  }
}

const ejemploEstilo = (estilo: Estilo) => escribirConEstilo({ anio: 2026, mes: 10, dia: 31 }, estilo) ?? '';

// ---------------------------------------------------------------------------
// Ajustar las filas

/** Una fila con las celdas que no se entendieron. */
export interface Entrada {
  fila: Fila;
  problemas: string[];
}

/** Columna que identifica cada fila: el eje (la primera de texto). */
export function claveDeFila(columnas: Columna[]): Columna | undefined {
  return columnas.find((c) => c.tipo === 'texto') ?? columnas[0];
}

/**
 * Antes de armar las filas: cortar donde empieza otra tabla (una fila que
 * repite los encabezados) y, si el conjunto es propio de cada mes y el
 * archivo trae varios meses, quedarse con las del mes que se carga.
 */
export function recortarDatos(opciones: {
  datos: Celda[][];
  archivo: ColumnaArchivo[];
  /** Columnas del archivo que van a columnas del conjunto (no se toman como "mes"). */
  usadas: Set<number>;
  /** Mes en que se carga, si el conjunto es propio de cada mes. */
  periodo: IdPeriodo | null;
  /** Mes del archivo elegido a mano ("2026-09" o "m9"); si falta, el que se carga. */
  mesArchivo?: string | null;
}): { datos: Celda[][]; notas: string[]; columnaMes: ColumnaDeMes | null; mesUsado: string | null } {
  const notas: string[] = [];
  let datos = opciones.datos;

  // Otra tabla debajo, con sus encabezados: se corta ahí.
  const encabezados = new Set(opciones.archivo.map((a) => normalizar(a.encabezado.replace(/\s\(\d+\)$/, ''))));
  if (encabezados.size >= 2) {
    const corte = datos.findIndex((fila) => {
      const textos = fila.filter((c): c is Extract<NonNullable<Celda>, { t: 's' }> => c?.t === 's').map((c) => normalizar(c.v));
      return textos.length >= 2 && textos.filter((t) => encabezados.has(t)).length >= Math.max(2, encabezados.size * 0.6);
    });
    if (corte > 0) {
      notas.push(`Debajo de los datos empieza otra tabla (repite los encabezados): se leyeron solo las ${corte} filas de arriba.`);
      datos = datos.slice(0, corte);
    }
  }

  let columnaMes: ColumnaDeMes | null = null;
  let mesUsado: string | null = null;
  if (opciones.periodo) {
    columnaMes = buscarColumnaDeMes(datos, opciones.archivo, opciones.usadas);
    if (columnaMes) {
      const nombre = opciones.archivo.find((a) => a.indice === columnaMes!.indice)?.encabezado ?? 'Mes';
      const elegido = opciones.mesArchivo && columnaMes.meses.includes(opciones.mesArchivo) ? opciones.mesArchivo : null;
      const objetivo = elegido ?? columnaMes.meses.find((m) => (m.startsWith('m') ? Number(m.slice(1)) === Number(opciones.periodo!.slice(5)) : m === opciones.periodo));
      mesUsado = objetivo ?? columnaMes.meses.at(-1)!;
      const cumple = (f: FechaLeida | null) => {
        if (!f?.mes) return false;
        if (mesUsado!.startsWith('m')) return f.mes === Number(mesUsado!.slice(1));
        return periodoDeFecha(f) === mesUsado || (f.anio === undefined && esDelMes(f, mesUsado!));
      };
      const antes = datos.length;
      const filtrados = datos.filter((_, i) => cumple(columnaMes!.fechas[i]));
      const lista = columnaMes.meses.map(nombreMesArchivo).join(', ');
      if (!objetivo && !elegido) {
        notas.push(`El archivo trae varios meses (${lista}) en la columna "${nombre}" y ninguno es ${nombreMesArchivo(opciones.periodo)}: se tomaron las filas de ${nombreMesArchivo(mesUsado)}, el más reciente. Puedes elegir otro abajo.`);
      } else {
        notas.push(`El archivo trae ${columnaMes.meses.length} meses en la columna "${nombre}": se tomaron solo las ${filtrados.length} filas de ${nombreMesArchivo(mesUsado)} (de ${antes}).`);
      }
      datos = filtrados;
    }
  }
  return { datos, notas, columnaMes, mesUsado };
}

/** Mediana de los valores absolutos distintos de cero. */
function mediana(valores: number[]): number | null {
  const v = valores.map(Math.abs).filter((x) => x > 0 && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

const FACTORES = [1e-6, 1e-3, 1e-2, 1e2, 1e3, 1e6];

/**
 * Por cuánto multiplicar los números nuevos para que queden en la escala de
 * los de antes (null si ya están bien). Solo saltos claros: x100, x1.000,
 * x1.000.000 o sus inversos; un cambio real nunca es de ese tamaño.
 */
export function factorDeEscala(nuevos: number[], antes: number[]): number | null {
  const a = mediana(nuevos);
  const b = mediana(antes);
  if (a === null || b === null) return null;
  const r = Math.log10(a / b);
  if (Math.abs(r) < 1.5) return null;
  for (const k of FACTORES) if (Math.abs(r - Math.log10(k)) <= 0.5) return 1 / k;
  return null;
}

function describirFactor(f: number): string {
  if (f === 100) return 'multiplicaron por 100 (venían como 0,145 en vez de 14,5 %)';
  if (f === 0.01) return 'dividieron por 100';
  const n = f >= 1 ? f : 1 / f;
  const texto = n.toLocaleString('es-CO');
  return f >= 1 ? `multiplicaron por ${texto}` : `dividieron por ${texto}`;
}

export interface AjusteFilas {
  entradas: Entrada[];
  notas: string[];
}

/**
 * Después de armar las filas: totales y repetidas, escala de los números,
 * estilo y orden de las fechas y, en una serie de tiempo, combinar con lo
 * que ya había.
 */
export function ajustarFilas(opciones: {
  columnas: Columna[];
  entradas: Entrada[];
  /** Filas que hay ahora en ese mes (o, si no hay, las del mes anterior): la referencia del formato. */
  referencia: Fila[];
  /** Filas que se reemplazan (para combinar); vacío si el mes es nuevo. */
  existentes: Fila[];
  combinar: boolean;
}): AjusteFilas {
  const { columnas, referencia } = opciones;
  const notas: string[] = [];
  let entradas = opciones.entradas;
  const eje = claveDeFila(columnas);
  const textos = columnas.filter((c) => c.tipo === 'texto');
  const idFila = (f: Fila) => textos.map((c) => normalizar(String(f[c.clave] ?? ''))).join('|');

  // Filas de totales que antes no estaban.
  if (eje && referencia.length) {
    const esTotal = (f: Fila) => textos.some((c) => /^(total|totales|gran total|suma)\b/i.test(normalizar(String(f[c.clave] ?? ''))));
    if (!referencia.some(esTotal)) {
      const sin = entradas.filter((e) => !esTotal(e.fila));
      if (sin.length < entradas.length && sin.length) {
        const n = entradas.length - sin.length;
        notas.push(n === 1 ? 'Se quitó la fila de totales, que antes no estaba.' : `Se quitaron ${n} filas de totales, que antes no estaban.`);
        entradas = sin;
      }
    }
  }

  // Repetidas: misma fila de texto (por ejemplo, la misma entidad dos veces). Queda la primera.
  if (textos.length) {
    const vistas = new Set<string>();
    const unicas: Entrada[] = [];
    for (const e of entradas) {
      const id = idFila(e.fila);
      if (id.replace(/\|/g, '') && vistas.has(id)) continue;
      vistas.add(id);
      unicas.push(e);
    }
    if (unicas.length < entradas.length) {
      const n = entradas.length - unicas.length;
      notas.push(`${n === 1 ? 'Una fila venía repetida' : `${n} filas venían repetidas`} (igual en "${eje?.nombre ?? 'el nombre'}"): quedó solo la primera vez.`);
      entradas = unicas;
    }
  }

  // Escala de los números (una nota por factor, con todas sus columnas).
  const porFactor = new Map<number, string[]>();
  for (const c of columnas) {
    if (!esNum(c.tipo)) continue;
    const nuevos = entradas.map((e) => e.fila[c.clave]).filter((v): v is number => typeof v === 'number');
    const antes = referencia.map((f) => f[c.clave]).filter((v): v is number => typeof v === 'number');
    const factor = factorDeEscala(nuevos, antes);
    if (!factor) continue;
    entradas = entradas.map((e) => (typeof e.fila[c.clave] === 'number' ? { ...e, fila: { ...e.fila, [c.clave]: redondear((e.fila[c.clave] as number) * factor) } } : e));
    porFactor.set(factor, [...(porFactor.get(factor) ?? []), `"${c.nombre}"`]);
  }
  for (const [factor, nombres] of porFactor) {
    notas.push(`${nombres.join(', ')}: los números se ${describirFactor(factor)}, para quedar como estaban.`);
  }

  // Fechas del eje: mismo estilo y mismo orden que antes.
  if (eje && eje.tipo === 'texto') {
    const etiquetas = referencia.map((f) => String(f[eje.clave] ?? '')).filter(Boolean);
    // El estilo de la fecha más reciente (si el eje son fechas): así lo nuevo
    // se escribe como lo último que se cargó.
    const recientes = [...etiquetas].sort((a, b) => ordenDe(fechaDeTexto(b) ?? {}) - ordenDe(fechaDeTexto(a) ?? {}));
    const estilo = estiloDeEtiquetas(etiquetas) && (estiloDe(recientes[0]) ?? estiloDeEtiquetas(etiquetas));
    if (estilo) {
      // Estilos que ya se usan: una fecha escrita en uno de ellos se deja como viene.
      const usados = new Set(etiquetas.map((e) => JSON.stringify(estiloDe(e))));
      let reescritas = 0;
      entradas = entradas.map((e) => {
        const valor = e.fila[eje.clave];
        if (typeof valor !== 'string') return e;
        if (usados.has(JSON.stringify(estiloDe(valor)))) return e;
        const f = fechaDeTexto(valor);
        const nuevo = f && escribirConEstilo(f, estilo);
        if (!nuevo || nuevo === valor) return e;
        reescritas++;
        return { ...e, fila: { ...e.fila, [eje.clave]: nuevo } };
      });
      if (reescritas) notas.push(`Las fechas de "${eje.nombre}" se escribieron con el estilo de antes (como "${ejemploEstilo(estilo)}").`);

      const fecha = (f: Fila) => fechaDeTexto(String(f[eje.clave] ?? ''));
      // Para emparejar filas viejas y nuevas: la fecha o, si no se entiende, el texto.
      const llave = (f: Fila) => {
        const x = fecha(f);
        return x ? `f${ordenDe(x)}` : `t${normalizar(String(f[eje.clave] ?? ''))}`;
      };
      const iguales = (a: Fila, b: Fila) => columnas.every((c) => (a[c.clave] ?? null) === (b[c.clave] ?? null));
      const ordenRef = etiquetas.map(fechaDeTexto).filter((f): f is FechaLeida => Boolean(f)).map(ordenDe);
      const descendente = ordenRef.length > 1 && ordenRef[0] > ordenRef[ordenRef.length - 1];

      if (opciones.combinar && opciones.existentes.length) {
        const nuevas = new Map<string, Entrada>();
        for (const e of entradas) nuevas.set(llave(e.fila), e);
        let actualizadas = 0;
        const combinadas: Entrada[] = opciones.existentes.map((fila) => {
          const nueva = nuevas.get(llave(fila));
          if (!nueva) return { fila, problemas: [] };
          nuevas.delete(llave(fila));
          // La fecha queda escrita como estaba.
          const conFecha = { ...nueva.fila, [eje.clave]: fila[eje.clave] };
          if (iguales(conFecha, fila)) return { fila, problemas: [] };
          actualizadas++;
          return { ...nueva, fila: conFecha };
        });
        const agregadas = [...nuevas.values()];
        combinadas.push(...agregadas);
        if (!agregadas.length && !actualizadas) notas.push('Se combinó con lo que había: el archivo no trae nada distinto.');
        else notas.push(`Se combinó con lo que había: ${agregadas.length === 1 ? 'se agregó 1 fila nueva' : `se agregaron ${agregadas.length} filas nuevas`} y ${actualizadas === 1 ? 'cambió 1' : `cambiaron ${actualizadas}`} de las que ya estaban; las demás quedaron igual.`);
        entradas = combinadas;
      }

      // Mismo orden que antes (de la más antigua a la más reciente, o al revés).
      const conFecha = entradas.map((e, i) => ({ e, i, f: fecha(e.fila) }));
      if (conFecha.every((x) => x.f)) {
        const ordenadas = [...conFecha].sort((a, b) => (descendente ? -1 : 1) * (ordenDe(a.f!) - ordenDe(b.f!)) || a.i - b.i).map((x) => x.e);
        if (ordenadas.some((e, i) => e !== entradas[i])) {
          if (!opciones.combinar) notas.push(`Las filas se ordenaron ${descendente ? 'de la más reciente a la más antigua' : 'de la más antigua a la más reciente'}, como antes.`);
          entradas = ordenadas;
        }
      }
    }
  }
  return { entradas, notas };
}

/** ¿El eje de estas filas son fechas? (para proponer "combinar"). */
export function esSerieDeTiempo(columnas: Columna[], filas: Fila[]): boolean {
  const eje = claveDeFila(columnas);
  if (!eje || !filas.length) return false;
  return estiloDeEtiquetas(filas.map((f) => String(f[eje.clave] ?? '')).filter(Boolean)) !== null;
}

/** Cuánto cambia: filas que se agregan, se quitan y celdas distintas. */
export function compararFilas(columnas: Columna[], antes: Fila[], despues: Fila[]): { agregadas: number; quitadas: number; celdas: number } {
  const eje = claveDeFila(columnas);
  const textos = columnas.filter((c) => c.tipo === 'texto');
  const id = (f: Fila) => textos.map((c) => normalizar(String(f[c.clave] ?? ''))).join('|');
  const previas = new Map<string, Fila[]>();
  for (const f of antes) previas.set(id(f), [...(previas.get(id(f)) ?? []), f]);
  let agregadas = 0;
  let celdas = 0;
  for (const f of despues) {
    const lista = previas.get(id(f));
    const previa = lista?.shift();
    if (!previa) {
      agregadas++;
      continue;
    }
    for (const c of columnas) if ((previa[c.clave] ?? null) !== (f[c.clave] ?? null)) celdas++;
  }
  const quitadas = [...previas.values()].reduce((n, l) => n + l.length, 0);
  return eje ? { agregadas, quitadas, celdas } : { agregadas: despues.length, quitadas: antes.length, celdas: 0 };
}
