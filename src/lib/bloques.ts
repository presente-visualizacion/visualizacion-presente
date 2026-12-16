// En qué meses aparece cada bloque (2026-12-16): un bloque se puede quitar
// de algunos meses sin borrarlo de los demás. Ver "Quitar de algunos meses"
// en PLAN.md.

import type { Operacion } from './edicion/operaciones';
import { conjuntosHuerfanos } from './edicion/plantillas';
import type { Bloque, IdPeriodo, Presentacion } from './tipos';

/** true si el bloque aparece en ese mes. */
export const visibleEn = (b: Bloque, periodo: IdPeriodo) => !b.ocultoEn?.includes(periodo);

/**
 * Quitar bloques de esos meses. Si quedan quitados de todos, se borran del
 * todo (y sus datos, si nadie más los usa).
 */
export function opsQuitarDeMeses(p: Presentacion, bloques: Bloque[], meses: IdPeriodo[]): Operacion[] {
  const ops: Operacion[] = [];
  const borrados = new Set<string>();
  for (const b of bloques) {
    const ocultos = p.periodos.filter((m) => meses.includes(m) || b.ocultoEn?.includes(m));
    if (ocultos.length >= p.periodos.length) {
      borrados.add(b.id);
      ops.push({ op: 'bloque.quitar', bloque: b.id });
    } else {
      ops.push({ op: 'bloque.meses', bloque: b.id, ocultoEn: ocultos });
    }
  }
  for (const c of conjuntosHuerfanos(p, borrados)) ops.push({ op: 'conjunto.quitar', conjunto: c });
  return ops;
}

/** Volver a poner el bloque en esos meses (o en todos, sin `meses`). */
export function opsMostrarEnMeses(b: Bloque, meses?: IdPeriodo[]): Operacion {
  const quedan = meses ? (b.ocultoEn ?? []).filter((m) => !meses.includes(m)) : [];
  return { op: 'bloque.meses', bloque: b.id, ocultoEn: quedan.length ? quedan : null };
}
