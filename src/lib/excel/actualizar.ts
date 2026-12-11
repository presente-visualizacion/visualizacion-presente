// "Subir Excel con varios datos" (2026-12-11): un libro con muchas hojas
// actualiza varios conjuntos de una vez. Para cada conjunto se busca la hoja
// que mejor le calza, se emparejan las columnas y se arman las filas igual
// que en la ventana de un solo conjunto (con "Ajustar al formato actual" si
// está prendido). Ver "Excel: subir y descargar (2026-12-11)" en PLAN.md.
//
// Sin React: se prueba en pruebas/excel-libro.prueba.ts.

import { filasDe } from '../datos';
import type { Operacion } from '../edicion/operaciones';
import { pesoJson, TOPES } from '../edicion/validar';
import type { ConjuntoDatos, Fila, FormatoFecha, IdPeriodo, OrigenExcel, Presentacion } from '../tipos';
import {
  ajustarFilas, compararFilas, emparejarColumnas, esDelMes, esSerieDeTiempo, fechaDeTexto, palabras, recortarDatos, ubicarEncabezados, type Emparejada, type Entrada,
  type FechaLeida,
} from './ajuste';
import { opsMes, type DestinoMes } from './cargar';
import type { Hoja, Libro } from './leer';
import { armarFilas, columnasDelArchivo, filasDeDatos, normalizar, proponerEncabezados, proponerTipo, rejillaDe, type Mapeo, type TipoPropuesto } from './tabla';

/** Un envío de guardado lleva como mucho esto (ver usarEdicion): cada operación debe caber. */
export const TOPE_OPERACION = 180_000;

export interface PlanConjunto {
  conjunto: ConjuntoDatos;
  /** Hoja de donde sale; null si no se encontró ninguna (no se carga). */
  hoja: string | null;
  /** Si la hoja la eligió la persona. */
  hojaElegida: boolean;
  encabezados: number;
  emparejadas: Record<string, Emparejada>;
  /** Encabezado del archivo de cada columna del conjunto (o null). */
  desde: Record<string, string | null>;
  filas: Fila[];
  problemas: number;
  notas: string[];
  /** Lo que hay ahora en ese mes (o en todos, si es igual en todos los meses). */
  antes: Fila[];
  cambios: { agregadas: number; quitadas: number; celdas: number };
  origen: OrigenExcel | null;
  /** Por qué no se puede cargar; null si se puede. */
  motivo: string | null;
}

export interface OpcionesLibro {
  /** Mes en que se cargan los conjuntos propios de cada mes. */
  destino: DestinoMes;
  ajustar: boolean;
  /** En series de tiempo iguales en todos los meses: agregar y actualizar en vez de reemplazar. */
  combinar: boolean;
  /** Hoja elegida a mano para un conjunto (null: no cargarlo). */
  hojas?: Record<string, string | null>;
  /** Hojas propuestas para todos (asignarHojas); si falta, cada uno elige la suya. */
  propuestas?: Record<string, string | null>;
  ahora?: string;
}

const visibles = (libro: Libro) => libro.hojas.filter((h) => !h.oculta && h.celdas.length);

/** Mes en el nombre de una hoja: "Septiembre", "Oct 2026", "Septiembre - Bancos". */
function mesEnNombre(nombre: string): FechaLeida | null {
  const entero = fechaDeTexto(nombre);
  if (entero?.mes) return entero;
  for (const parte of nombre.split(/\s*[-–_|·]\s*|\s+/)) {
    const f = fechaDeTexto(parte);
    if (f?.mes) return f;
  }
  return null;
}

interface Calce {
  /** Parecido del nombre de la hoja con el de los datos (0 a 3, más el mes). */
  nombre: number;
  /** Parte de las columnas encontradas y qué tan bien (0 a 1). */
  columnas: number;
  calidad: number;
}

/** Qué tanto calza una hoja con un conjunto: su nombre y cuántas columnas encuentra. */
function calceHoja(conjunto: ConjuntoDatos, hoja: Hoja, periodo: IdPeriodo): Calce {
  let nombre = 0;
  const hojaNorm = normalizar(hoja.nombre);
  if (conjunto.origen?.hoja === hoja.nombre) nombre = 3;
  else if (hojaNorm === normalizar(conjunto.nombre.slice(0, 31)) || hojaNorm === normalizar(conjunto.nombre)) nombre = 3;
  else {
    const a = new Set(palabras(hoja.nombre));
    const b = new Set(palabras(conjunto.nombre));
    if (a.size && b.size) {
      let comunes = 0;
      for (const x of a) if (b.has(x)) comunes++;
      nombre = (4 * comunes) / (a.size + b.size);
    }
  }
  // Libros con una hoja por mes ("Septiembre", "Oct 2026"): la del mes que se carga.
  if (conjunto.porPeriodo) {
    const mesHoja = mesEnNombre(hoja.nombre);
    if (mesHoja) nombre += esDelMes(mesHoja, periodo) ? 2 : -1;
  }
  // Las hojas de índice y de textos del Excel que descarga la herramienta.
  if (nombre < 3 && ['contenido', 'textos'].includes(hojaNorm)) return { nombre: 0, columnas: 0, calidad: 0 };
  const rejilla = rejillaDe(hoja, 'filas');
  const fila = proponerEncabezados(rejilla);
  const archivo = columnasDelArchivo(rejilla, fila, 'filas');
  const datos = filasDeDatos(rejilla, { orientacion: 'filas', encabezados: fila, hasta: 'vacia', invertir: false }).slice(0, 60);
  const propuestos = new Map(archivo.map((c) => [c.indice, proponerTipo(datos.map((f) => f[c.indice] ?? null))]));
  const emparejadas = Object.values(emparejarColumnas(conjunto.columnas, archivo, propuestos, conjunto.origen?.columnas, false)).filter((e) => e.indice !== null);
  return {
    nombre,
    columnas: emparejadas.length / Math.max(1, conjunto.columnas.length),
    calidad: emparejadas.length ? emparejadas.reduce((n, e) => n + e.puntaje, 0) / emparejadas.length : 0,
  };
}

/**
 * Sirve si el nombre se parece (comparten palabras) y encuentra al menos la
 * mitad de las columnas, o si encuentra todas casi con el mismo nombre.
 */
const sirve = (c: Calce) => (c.nombre >= 1 && c.columnas >= 0.5) || c.nombre >= 3 || (c.columnas === 1 && c.calidad >= 0.9);
const puntaje = (c: Calce) => c.nombre + 2 * c.columnas;

/**
 * Hoja de cada conjunto. Si varios quieren la misma hoja, se la queda el de
 * nombre más parecido (los demás buscan otra): así "Desembolsos" va a
 * "Desembolsos mensuales" y no a "TPP desembolso por línea".
 */
export function asignarHojas(p: Presentacion, libro: Libro, periodo: IdPeriodo): Record<string, string | null> {
  const hojas = visibles(libro);
  const candidatas = new Map<string, { hoja: string; calce: Calce }[]>();
  for (const c of Object.values(p.datos)) {
    const lista = hojas.map((h) => ({ hoja: h.nombre, calce: calceHoja(c, h, periodo) })).filter((x) => sirve(x.calce));
    lista.sort((a, b) => puntaje(b.calce) - puntaje(a.calce));
    candidatas.set(c.id, lista);
  }
  const asignadas: Record<string, string | null> = {};
  const pendientes = new Set(candidatas.keys());
  for (let vuelta = 0; vuelta < hojas.length + 1 && pendientes.size; vuelta++) {
    // Cada uno pide su mejor hoja que le quede.
    const piden = new Map<string, { id: string; nombre: number }[]>();
    for (const id of pendientes) {
      const mejor = candidatas.get(id)![0];
      if (!mejor) {
        asignadas[id] = null;
        pendientes.delete(id);
        continue;
      }
      piden.set(mejor.hoja, [...(piden.get(mejor.hoja) ?? []), { id, nombre: mejor.calce.nombre }]);
    }
    for (const [hoja, lista] of piden) {
      const maximo = Math.max(...lista.map((x) => x.nombre));
      for (const x of lista) {
        if (x.nombre >= maximo - 0.15) {
          asignadas[x.id] = hoja;
          pendientes.delete(x.id);
        } else {
          candidatas.get(x.id)!.shift();
        }
      }
    }
  }
  for (const id of pendientes) asignadas[id] = null;
  return asignadas;
}

/** La hoja que mejor calza con un conjunto, o null si ninguna calza. */
export function elegirHoja(libro: Libro, conjunto: ConjuntoDatos, periodo: IdPeriodo): string | null {
  let mejor: { hoja: string; p: number } | null = null;
  for (const hoja of visibles(libro)) {
    const calce = calceHoja(conjunto, hoja, periodo);
    if (sirve(calce) && (!mejor || puntaje(calce) > mejor.p)) mejor = { hoja: hoja.nombre, p: puntaje(calce) };
  }
  return mejor?.hoja ?? null;
}

/** Filas de referencia para el formato: las del mes, o las del último mes que tenga. */
export function filasActuales(p: Presentacion, conjunto: ConjuntoDatos, destino: DestinoMes): { antes: Fila[]; referencia: Fila[] } {
  if (!conjunto.porPeriodo) {
    const filas = conjunto.filas ?? [];
    return { antes: filas, referencia: filas };
  }
  const delMes = destino.nuevo ? undefined : filasDe(conjunto, destino.periodo);
  if (delMes?.length) return { antes: delMes, referencia: delMes };
  const anteriores = [...p.periodos].reverse().map((m) => filasDe(conjunto, m)).find((f) => f?.length) ?? [];
  // Un mes nuevo empieza como copia del último ("Nuevo mes").
  return { antes: destino.nuevo ? anteriores : [], referencia: anteriores };
}

/** Plan de carga de un conjunto desde una hoja del libro (o desde la que mejor calce). */
export function planConjunto(p: Presentacion, libro: Libro, conjunto: ConjuntoDatos, opciones: OpcionesLibro): PlanConjunto {
  const elegida = opciones.hojas && Object.hasOwn(opciones.hojas, conjunto.id) ? opciones.hojas[conjunto.id] : undefined;
  const asignada = opciones.propuestas && Object.hasOwn(opciones.propuestas, conjunto.id) ? opciones.propuestas[conjunto.id] : undefined;
  const hojaNombre = elegida !== undefined ? elegida : asignada !== undefined ? asignada : elegirHoja(libro, conjunto, opciones.destino.periodo);
  const { antes, referencia } = filasActuales(p, conjunto, opciones.destino);
  const vacio: PlanConjunto = {
    conjunto, hoja: null, hojaElegida: elegida !== undefined, encabezados: 1, emparejadas: {}, desde: {}, filas: [], problemas: 0, notas: [], antes,
    cambios: { agregadas: 0, quitadas: 0, celdas: 0 }, origen: null, motivo: 'No se encontró una hoja para estos datos.',
  };
  const hoja = hojaNombre ? libro.hojas.find((h) => h.nombre === hojaNombre) : undefined;
  if (!hoja) return { ...vacio, motivo: elegida === null ? 'No se carga.' : vacio.motivo };

  const origen = conjunto.origen;
  const orientacion = origen?.hoja === hoja.nombre ? origen.orientacion : 'filas';
  const rejilla = rejillaDe(hoja, orientacion);
  const propuesta = origen?.hoja === hoja.nombre ? origen.encabezados : proponerEncabezados(rejilla);
  const encabezados = ubicarEncabezados(rejilla, conjunto.columnas, origen?.columnas.map((c) => c.encabezado) ?? [], propuesta, orientacion);
  const lectura = { orientacion, encabezados, hasta: origen?.hasta ?? ('vacia' as const), invertir: origen?.invertir ?? false };
  const archivo = columnasDelArchivo(rejilla, encabezados, orientacion);
  let datos = filasDeDatos(rejilla, lectura);
  const propuestos = new Map<number, TipoPropuesto>(archivo.map((c) => [c.indice, proponerTipo(datos.map((f) => f[c.indice] ?? null))]));
  const emparejadas = emparejarColumnas(conjunto.columnas, archivo, propuestos, origen?.columnas);
  const usadas = new Set(Object.values(emparejadas).map((e) => e.indice).filter((i): i is number => i !== null));

  const notas: string[] = [];
  if (opciones.ajustar) {
    const r = recortarDatos({ datos, archivo, usadas, periodo: conjunto.porPeriodo ? opciones.destino.periodo : null });
    datos = r.datos;
    notas.push(...r.notas);
  }

  const mapeo: Mapeo[] = conjunto.columnas.map((c) => {
    const indice = emparejadas[c.clave].indice;
    const recordada = origen?.columnas.find((x) => x.clave === c.clave);
    const fechas: FormatoFecha | undefined = indice === null ? undefined : recordada?.fechas ?? propuestos.get(indice)?.fechas ?? 'dia';
    return { columna: c, indice, fechas };
  });
  const armadas = armarFilas(datos, mapeo, origen?.sobrantes ?? 'ultimas');
  let entradas: Entrada[] = armadas.filas.map((fila, i) => ({ fila, problemas: conjunto.columnas.filter((c) => armadas.problemas.has(`${i}|${c.clave}`)).map((c) => c.clave) }));
  if (armadas.total > TOPES.filasPorMes) notas.push(`El archivo tiene ${armadas.total} filas y el máximo es ${TOPES.filasPorMes}: se cargan las ${origen?.sobrantes === 'primeras' ? 'primeras' : 'últimas'}.`);
  if (opciones.ajustar) {
    const combinar = opciones.combinar && !conjunto.porPeriodo && esSerieDeTiempo(conjunto.columnas, antes);
    const r = ajustarFilas({ columnas: conjunto.columnas, entradas, referencia, existentes: antes, combinar });
    entradas = r.entradas;
    notas.push(...r.notas);
  }
  const filas = entradas.map((e) => e.fila);
  const problemas = entradas.reduce((n, e) => n + e.problemas.length, 0);

  const desde: Record<string, string | null> = {};
  for (const c of conjunto.columnas) desde[c.clave] = archivo.find((a) => a.indice === emparejadas[c.clave].indice)?.encabezado ?? null;
  const faltan = conjunto.columnas.filter((c) => desde[c.clave] === null);

  let motivo: string | null = null;
  if (faltan.length === conjunto.columnas.length) motivo = 'No se encontró ninguna de sus columnas en la hoja.';
  else if (!filas.length) motivo = 'La hoja no tiene filas con datos para estas columnas.';
  if (faltan.length && !motivo) notas.push(`No se encontró: ${faltan.map((c) => `"${c.nombre}"`).join(', ')}. Quedará vacía.`);
  if (problemas) notas.push(`${problemas === 1 ? '1 celda no se entendió y queda vacía' : `${problemas} celdas no se entendieron y quedan vacías`}.`);

  const nuevoOrigen: OrigenExcel = {
    archivo: libro.archivo.slice(0, 200),
    hoja: hoja.nombre.slice(0, 100),
    orientacion,
    encabezados,
    columnas: conjunto.columnas.flatMap((c) => {
      const encabezado = desde[c.clave];
      if (!encabezado) return [];
      const fechas = mapeo.find((m) => m.columna.clave === c.clave)?.fechas;
      const indice = emparejadas[c.clave].indice;
      return [{ clave: c.clave, encabezado: encabezado.slice(0, TOPES.titulo), ...(c.tipo === 'texto' && indice !== null && propuestos.get(indice)?.fechas && fechas ? { fechas } : {}) }];
    }).slice(0, 40),
    hasta: lectura.hasta,
    ...(lectura.invertir ? { invertir: true } : {}),
    ...(armadas.total > TOPES.filasPorMes ? { sobrantes: origen?.sobrantes ?? 'ultimas' } : {}),
    cargado: opciones.ahora ?? new Date().toISOString(),
    periodo: conjunto.porPeriodo ? opciones.destino.periodo : null,
  };

  const plan: PlanConjunto = {
    conjunto, hoja: hoja.nombre, hojaElegida: elegida !== undefined, encabezados, emparejadas, desde, filas, problemas, notas, antes,
    cambios: compararFilas(conjunto.columnas, antes, filas), origen: nuevoOrigen, motivo,
  };
  if (!motivo && pesoJson(opsDeUnPlan(plan, opciones.destino)[0]) > TOPE_OPERACION) plan.motivo = 'Son demasiados datos para cargar de una vez.';
  return plan;
}

/** Planes de todos los conjuntos de la presentación con ese libro. */
export function planesDeLibro(p: Presentacion, libro: Libro, opciones: OpcionesLibro): PlanConjunto[] {
  const propuestas = opciones.propuestas ?? asignarHojas(p, libro, opciones.destino.periodo);
  return Object.values(p.datos).map((c) => planConjunto(p, libro, c, { ...opciones, propuestas }));
}

function opsDeUnPlan(plan: PlanConjunto, destino: DestinoMes): Operacion[] {
  const { conjunto } = plan;
  return [
    { op: 'datos.filas', conjunto: conjunto.id, periodo: conjunto.porPeriodo ? destino.periodo : null, valor: plan.filas },
    ...(plan.origen ? [{ op: 'datos.origen' as const, conjunto: conjunto.id, valor: plan.origen }] : []),
  ];
}

/** ¿Este plan cambia algo? */
export const cambiaAlgo = (plan: PlanConjunto) => plan.cambios.agregadas + plan.cambios.quitadas + plan.cambios.celdas > 0;

/** Operaciones de los planes elegidos: el mes nuevo (si hace falta) y las filas de cada conjunto. */
export function opsDePlanes(p: Presentacion, planes: PlanConjunto[], destino: DestinoMes): Operacion[] {
  const validos = planes.filter((x) => !x.motivo);
  if (!validos.length) return [];
  return [...opsMes(p, destino), ...validos.flatMap((x) => opsDeUnPlan(x, destino))];
}
