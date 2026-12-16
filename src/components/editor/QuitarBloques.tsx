'use client';

// Quitar uno o varios bloques eligiendo de qué meses (2026-12-16): solo del
// mes que se ve, de todos (se borra) o de los meses que se marquen. Ver
// "Quitar de algunos meses" en PLAN.md.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { opsQuitarDeMeses } from '@/lib/bloques';
import type { Operacion } from '@/lib/edicion/operaciones';
import { nombrePeriodo } from '@/lib/periodos';
import type { Bloque, IdPeriodo, Presentacion } from '@/lib/tipos';
import { CLASE_BOTON, CLASE_BOTON_PRINCIPAL } from './piezas';

type Cuales = 'mes' | 'todos' | 'elegidos';

/**
 * Pide de qué meses quitar los bloques y devuelve las operaciones. Con un
 * solo mes en la presentación no pregunta: los quita.
 */
export function usarQuitarBloques(presentacion: Presentacion, periodo: IdPeriodo, cambiar: (ops: Operacion[]) => void) {
  const [bloques, setBloques] = useState<Bloque[] | null>(null);
  const pedir = (lista: Bloque[], alTerminar?: () => void) => {
    if (!lista.length) return;
    // Los meses en que siguen apareciendo; si es uno solo, no hay nada que preguntar.
    const conMeses = presentacion.periodos.filter((m) => lista.some((b) => !b.ocultoEn?.includes(m)));
    if (conMeses.length <= 1) {
      cambiar(opsQuitarDeMeses(presentacion, lista, presentacion.periodos));
      alTerminar?.();
      return;
    }
    setBloques(lista);
    terminar.current = alTerminar;
  };
  const terminar = useRef<(() => void) | undefined>(undefined);
  const dialogo = bloques ? (
    <DialogoQuitar
      presentacion={presentacion}
      periodo={periodo}
      bloques={bloques}
      onCerrar={() => setBloques(null)}
      onQuitar={(meses) => {
        cambiar(opsQuitarDeMeses(presentacion, bloques, meses));
        setBloques(null);
        terminar.current?.();
      }}
    />
  ) : null;
  return { pedir, dialogo };
}

function DialogoQuitar({ presentacion, periodo, bloques, onCerrar, onQuitar }: {
  presentacion: Presentacion;
  periodo: IdPeriodo;
  bloques: Bloque[];
  onCerrar: () => void;
  onQuitar: (meses: IdPeriodo[]) => void;
}) {
  const [cuales, setCuales] = useState<Cuales>('mes');
  // Al marcar meses, se parte del que se ve.
  const [elegidos, setElegidos] = useState<IdPeriodo[]>([periodo]);
  const primero = useRef<HTMLInputElement>(null);
  useEffect(() => {
    primero.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);

  const uno = bloques.length === 1;
  const mes = nombrePeriodo(periodo);
  // Meses en que todavía aparece alguno (los otros ya están quitados).
  const meses = presentacion.periodos.filter((m) => bloques.some((b) => !b.ocultoEn?.includes(m)));
  const quitar = () => {
    if (cuales === 'mes') onQuitar([periodo]);
    else if (cuales === 'todos') onQuitar(presentacion.periodos);
    else if (elegidos.length) onQuitar(elegidos);
  };
  const todos = cuales === 'todos' || (cuales === 'elegidos' && meses.every((m) => elegidos.includes(m)));
  const opcion = (valor: Cuales, titulo: string, detalle: string) => (
    <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${cuales === valor ? 'border-primario bg-tinte' : 'border-linea-fuerte hover:bg-fondo-app'}`}>
      <input ref={valor === 'mes' ? primero : undefined} type="radio" name="cuales" checked={cuales === valor} onChange={() => setCuales(valor)} className="mt-1 accent-[var(--color-primario)]" />
      <span>
        <span className="block text-[15px] font-semibold text-tinta">{titulo}</span>
        <span className="block text-[13px] leading-snug text-tinta-suave">{detalle}</span>
      </span>
    </label>
  );

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 p-4" onPointerDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-quitar" className="w-full max-w-[440px] space-y-4 rounded-2xl bg-white p-5 shadow-xl">
        <div>
          <h2 id="titulo-quitar" className="text-[18px] font-bold text-tinta">{uno ? 'Quitar el bloque' : `Quitar ${bloques.length} bloques`}</h2>
          <p className="mt-1 text-[14px] text-tinta-suave">¿De qué meses?</p>
        </div>
        <div className="space-y-2">
          {opcion('mes', `Solo de ${mes}`, 'En los demás meses sigue igual.')}
          {opcion('elegidos', 'De los meses que elija', 'Marca los meses de los que se quita.')}
          {cuales === 'elegidos' && (
            <div className="ml-2 grid max-h-[220px] grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-lg border border-linea p-3">
              {meses.map((m) => (
                <label key={m} className="flex items-center gap-2 text-[14px] text-tinta">
                  <input
                    type="checkbox"
                    checked={elegidos.includes(m)}
                    onChange={(e) => setElegidos((x) => (e.target.checked ? [...x, m] : x.filter((y) => y !== m)))}
                    className="accent-[var(--color-primario)]"
                  />
                  {nombrePeriodo(m)}
                </label>
              ))}
              <div className="col-span-2 mt-1 flex gap-3 text-[13px]">
                <button type="button" className="font-semibold text-primario hover:underline" onClick={() => setElegidos(meses)}>Todos</button>
                <button type="button" className="font-semibold text-primario hover:underline" onClick={() => setElegidos([])}>Ninguno</button>
              </div>
            </div>
          )}
          {opcion('todos', 'De todos los meses', uno ? 'Se borra el bloque (Ctrl+Z lo devuelve).' : 'Se borran los bloques (Ctrl+Z los devuelve).')}
        </div>
        {todos && cuales === 'elegidos' && <p className="text-[13px] text-[#8E1015]">Con todos los meses marcados, {uno ? 'el bloque se borra' : 'los bloques se borran'}.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={CLASE_BOTON} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={CLASE_BOTON_PRINCIPAL} onClick={quitar} disabled={cuales === 'elegidos' && !elegidos.length}>
            {todos ? 'Borrar' : 'Quitar'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
