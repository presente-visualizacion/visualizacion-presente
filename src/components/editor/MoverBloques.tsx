'use client';

// Mover y agrandar bloques arrastrando sobre la diapositiva (al editar).
// Cada bloque tiene un marco: se arrastra para moverlo y se tira de los bordes
// o las esquinas para cambiar su tamaño. Todo se acomoda a la cuadrícula libre
// fina de 48 columnas x 32 filas; si la diapositiva no era libre, pasa a serlo con
// todo donde estaba. Ver "Mover bloques en la diapositiva" en PLAN.md.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BringToFront, ChartColumn, Group, Hash, Heading, Image as IconoImagen, LayoutGrid, Lock, LockOpen, Pencil, SendToBack, Shapes, Table2, Trash2, Type, Ungroup, type LucideIcon } from 'lucide-react';
import { COLUMNAS_LIBRE, FILAS_LIBRE, ubicacionArrastrada, type Bordes } from '@/lib/disposicion';
import { visibleEn } from '@/lib/bloques';
import { modoZona, TITULO_EN_HOJA, ubicacionTitulo } from '@/lib/encabezado';
import type { Operacion } from '@/lib/edicion/operaciones';
import { lugaresLibres, opsCambiarDisposicion } from '@/lib/edicion/plantillas';
import { MEDIO_X, MEDIO_Y } from '@/components/diapositivas/Diapositiva';
import type { Bloque, Diapositiva, IdPeriodo, Presentacion, Ubicacion } from '@/lib/tipos';
import { usarQuitarBloques } from './QuitarBloques';

const NOMBRES: Record<Bloque['tipo'], string> = { grafico: 'Gráfico', tabla: 'Tabla', texto: 'Texto', cifras: 'Cifras', tarjetas: 'Tarjetas', imagen: 'Imagen', figura: 'Figura' };
export const ICONOS_BLOQUE = { grafico: ChartColumn, tabla: Table2, texto: Type, cifras: Hash, tarjetas: LayoutGrid, imagen: IconoImagen, figura: Shapes };

interface Caja { x: number; y: number; w: number; h: number }
interface Arrastre {
  /** Bloques que se mueven (o el único al que se le cambia el tamaño). */
  ids: string[];
  bordes: Bordes | null; // null: mover
  x0: number;
  y0: number;
  desde: Record<string, Ubicacion>;
  ahora: Record<string, Ubicacion>;
  movio: boolean;
}

const igual = (a: Ubicacion, b: Ubicacion) => a.columna === b.columna && a.ancho === b.ancho && a.fila === b.fila && a.alto === b.alto;
const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

const TIRADORES: { nombre: string; bordes: Bordes; clase: string; cursor: string }[] = [
  { nombre: 'esquina de arriba a la izquierda', bordes: { izq: true, der: false, arr: true, aba: false }, clase: '-left-[8px] -top-[8px]', cursor: 'nwse-resize' },
  { nombre: 'esquina de arriba a la derecha', bordes: { izq: false, der: true, arr: true, aba: false }, clase: '-right-[8px] -top-[8px]', cursor: 'nesw-resize' },
  { nombre: 'esquina de abajo a la izquierda', bordes: { izq: true, der: false, arr: false, aba: true }, clase: '-bottom-[8px] -left-[8px]', cursor: 'nesw-resize' },
  { nombre: 'esquina de abajo a la derecha', bordes: { izq: false, der: true, arr: false, aba: true }, clase: '-bottom-[8px] -right-[8px]', cursor: 'nwse-resize' },
  { nombre: 'borde de arriba', bordes: { izq: false, der: false, arr: true, aba: false }, clase: 'left-1/2 -top-[8px] -translate-x-1/2', cursor: 'ns-resize' },
  { nombre: 'borde de abajo', bordes: { izq: false, der: false, arr: false, aba: true }, clase: 'left-1/2 -bottom-[8px] -translate-x-1/2', cursor: 'ns-resize' },
  { nombre: 'borde izquierdo', bordes: { izq: true, der: false, arr: false, aba: false }, clase: '-left-[8px] top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  { nombre: 'borde derecho', bordes: { izq: false, der: true, arr: false, aba: false }, clase: '-right-[8px] top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
];

/** Id nuevo de grupo: "g-k3f9x2ab". */
function nuevoGrupo(): string {
  const azar = new Uint8Array(8);
  crypto.getRandomValues(azar);
  return `g-${Array.from(azar, (n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('')}`;
}

/**
 * Mover un grupo de bloques `dc` columnas y `df` filas sin que ninguno se
 * salga de la cuadrícula: el corrimiento se recorta para todos por igual.
 */
export function moverJuntos(lugares: Ubicacion[], dc: number, df: number): Ubicacion[] {
  const c = limitar(dc, Math.max(...lugares.map((u) => 1 - u.columna)), Math.min(...lugares.map((u) => COLUMNAS_LIBRE - (u.columna + u.ancho - 1))));
  const f = limitar(df, Math.max(...lugares.map((u) => 1 - u.fila)), Math.min(...lugares.map((u) => FILAS_LIBRE - (u.fila + u.alto - 1))));
  return lugares.map((u) => ({ ...u, columna: u.columna + c, fila: u.fila + f }));
}

/** Los ids elegidos, con todos los de sus grupos (en el orden de la diapositiva). */
export function conSusGrupos(bloques: Bloque[], ids: string[]): string[] {
  const grupos = new Set(bloques.filter((b) => ids.includes(b.id) && b.grupo).map((b) => b.grupo));
  return bloques.filter((b) => ids.includes(b.id) || (b.grupo && grupos.has(b.grupo))).map((b) => b.id);
}

/**
 * Ir a editar un bloque en el panel (o el título, con `TITULO_EN_HOJA`): el
 * panel abre la pestaña de la diapositiva y baja hasta él (ver PanelEdicion).
 */
export function irAEditar(id: string) {
  window.dispatchEvent(new CustomEvent('vp:editar', { detail: id }));
}

/** Una pieza que se mueve en la diapositiva: un bloque o, en la hoja libre, el título. */
interface Pieza {
  id: string;
  nombre: string;
  Icono: LucideIcon;
  /** Número del bloque (null: el título). */
  numero: number | null;
  bloque?: Bloque;
}

/** Tiradores invisibles a lo largo de los bordes: se estira desde cualquier parte del borde. */
const BORDES_INVISIBLES: { bordes: Bordes; clase: string; cursor: string }[] = [
  { bordes: { izq: false, der: false, arr: true, aba: false }, clase: 'left-[14px] right-[14px] -top-[4px] h-[12px]', cursor: 'ns-resize' },
  { bordes: { izq: false, der: false, arr: false, aba: true }, clase: 'left-[14px] right-[14px] -bottom-[4px] h-[12px]', cursor: 'ns-resize' },
  { bordes: { izq: true, der: false, arr: false, aba: false }, clase: 'top-[14px] bottom-[14px] -left-[4px] w-[12px]', cursor: 'ew-resize' },
  { bordes: { izq: false, der: true, arr: false, aba: false }, clase: 'top-[14px] bottom-[14px] -right-[4px] w-[12px]', cursor: 'ew-resize' },
  { bordes: { izq: true, der: false, arr: true, aba: false }, clase: '-left-[4px] -top-[4px] h-[18px] w-[18px]', cursor: 'nwse-resize' },
  { bordes: { izq: false, der: true, arr: true, aba: false }, clase: '-right-[4px] -top-[4px] h-[18px] w-[18px]', cursor: 'nesw-resize' },
  { bordes: { izq: true, der: false, arr: false, aba: true }, clase: '-bottom-[4px] -left-[4px] h-[18px] w-[18px]', cursor: 'nesw-resize' },
  { bordes: { izq: false, der: true, arr: false, aba: true }, clase: '-bottom-[4px] -right-[4px] h-[18px] w-[18px]', cursor: 'nwse-resize' },
];

export function MoverBloques({ presentacion, diapositiva, periodo, seleccionado, onSeleccionar, cambiar }: {
  presentacion: Presentacion;
  diapositiva: Diapositiva;
  periodo: IdPeriodo;
  seleccionado: string | null;
  onSeleccionar: (bloque: string | null) => void;
  cambiar: (ops: Operacion | Operacion[], grupo?: string) => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [cuerpo, setCuerpo] = useState<Caja | null>(null);
  const [cajas, setCajas] = useState<Record<string, Caja>>({});
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  // Otros bloques elegidos además de `seleccionado` (con Mayúscula o Ctrl).
  const [otros, setOtros] = useState<string[]>([]);
  useEffect(() => { if (!seleccionado) setOtros([]); }, [seleccionado]);
  const quitar = usarQuitarBloques(presentacion, periodo, (ops) => cambiar(ops));

  const hoja = modoZona(diapositiva) === 'hoja';
  const visibles = diapositiva.bloques.filter((b) => visibleEn(b, periodo));
  const lugares = lugaresLibres(diapositiva);
  const bloqueDe = (id: string) => diapositiva.bloques.find((b) => b.id === id);
  const lugarDe = (id: string) => (id === TITULO_EN_HOJA ? ubicacionTitulo(diapositiva, presentacion) : lugares[diapositiva.bloques.findIndex((b) => b.id === id)]);
  const piezas: Pieza[] = [
    ...(hoja ? [{ id: TITULO_EN_HOJA, nombre: 'Título', Icono: Heading, numero: null }] : []),
    ...diapositiva.bloques.flatMap((b, i) => (visibleEn(b, periodo) ? [{ id: b.id, nombre: NOMBRES[b.tipo], Icono: ICONOS_BLOQUE[b.tipo], numero: i + 1, bloque: b }] : [])),
  ];
  const existe = (id: string) => piezas.some((x) => x.id === id);
  // Lo elegido: el principal, los otros y todos los de sus grupos (el título, si está, primero).
  const ids = seleccionado && existe(seleccionado) ? [seleccionado, ...otros.filter((o) => o !== seleccionado && existe(o))] : [];
  const seleccion = [...(ids.includes(TITULO_EN_HOJA) ? [TITULO_EN_HOJA] : []), ...conSusGrupos(visibles, ids)];
  const elegidos = seleccion.map(bloqueDe).filter((b): b is Bloque => Boolean(b));
  const fijo = (id: string) => Boolean(bloqueDe(id)?.fijo);

  // Dónde está cada cosa, en px de la diapositiva (1280 x 720).
  const medir = useCallback(() => {
    const el = raiz.current;
    const lienzo = el?.parentElement;
    if (!el || !lienzo) return;
    const base = el.getBoundingClientRect();
    const escala = base.width / 1280 || 1;
    const relativa = (r: DOMRect): Caja => ({ x: (r.left - base.left) / escala, y: (r.top - base.top) / escala, w: r.width / escala, h: r.height / escala });
    const c = lienzo.querySelector('[data-vp-cuerpo]');
    setCuerpo(c ? relativa(c.getBoundingClientRect()) : null);
    const nuevas: Record<string, Caja> = {};
    lienzo.querySelectorAll<HTMLElement>('[data-vp-bloque]').forEach((b) => {
      const id = b.dataset.vpBloque!;
      if (!b.closest('[data-vp-cuerpo]')) return;
      nuevas[id] = relativa(b.getBoundingClientRect());
    });
    setCajas(nuevas);
  }, []);

  useLayoutEffect(() => {
    medir();
    const t = setTimeout(medir, 400);
    const el = raiz.current;
    const observador = new ResizeObserver(medir);
    if (el) observador.observe(el);
    return () => { clearTimeout(t); observador.disconnect(); };
  }, [medir, diapositiva, periodo]);

  if (!cuerpo) return <div ref={raiz} className="pointer-events-none absolute inset-0" />;

  // La cuadrícula se estira medio espacio por fuera del cuerpo (ver Diapositiva.tsx).
  const pasoX = (cuerpo.w + 2 * MEDIO_X) / COLUMNAS_LIBRE;
  const pasoY = (cuerpo.h + 2 * MEDIO_Y) / FILAS_LIBRE;
  const cajaDe = (u: Ubicacion): Caja => ({
    x: cuerpo.x + (u.columna - 1) * pasoX,
    y: cuerpo.y + (u.fila - 1) * pasoY,
    w: u.ancho * pasoX - 2 * MEDIO_X,
    h: u.alto * pasoY - 2 * MEDIO_Y,
  });
  const escala = () => (raiz.current?.getBoundingClientRect().width ?? 1280) / 1280;

  /** Las operaciones para dejar esas piezas en esos lugares (pasando a libre si hace falta). */
  const opsUbicar = (nuevos: Record<string, Ubicacion>): Operacion[] => {
    const ops = (diapositiva.disposicion ?? 'una') === 'libre' ? [] : opsCambiarDisposicion(diapositiva, 'libre');
    for (const [id, u] of Object.entries(nuevos)) {
      if (id === TITULO_EN_HOJA) ops.push({ op: 'diapositiva.encabezado', diapositiva: diapositiva.id, valor: { ...diapositiva.encabezado, ubicacion: u } });
      else ops.push({ op: 'bloque.aspecto', bloque: id, fondo: bloqueDe(id)?.fondo ?? null, ubicacion: u });
    }
    return ops;
  };

  const elegir = (id: string, sumar: boolean) => {
    if (!sumar || !seleccionado) {
      onSeleccionar(id);
      setOtros([]);
      return;
    }
    // Con Mayúscula o Ctrl: lo suma o lo saca (con su grupo).
    const delGrupo = id === TITULO_EN_HOJA ? [id] : conSusGrupos(visibles, [id]);
    if (seleccion.includes(id)) {
      const quedan = seleccion.filter((x) => !delGrupo.includes(x));
      onSeleccionar(quedan[0] ?? null);
      setOtros(quedan.slice(1));
    } else {
      setOtros([...otros, ...delGrupo]);
    }
  };

  const editar = (id: string) => {
    if (!seleccion.includes(id)) elegir(id, false);
    irAEditar(id);
  };

  const empezar = (e: React.PointerEvent, pieza: string, bordes: Bordes | null) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (!bordes && (e.shiftKey || e.ctrlKey || e.metaKey)) return elegir(pieza, true);
    // Estirar: solo esa pieza. Mover: lo elegido si la pieza estaba entre lo
    // elegido; si no, solo ella (y su grupo).
    const delGrupo = pieza === TITULO_EN_HOJA ? [pieza] : conSusGrupos(visibles, [pieza]);
    const mueve = bordes ? [pieza] : seleccion.includes(pieza) ? seleccion : delGrupo;
    if (!seleccion.includes(pieza)) elegir(pieza, false);
    if (mueve.some(fijo)) return; // Fijos: solo se eligen.
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const desde = Object.fromEntries(mueve.map((id) => [id, lugarDe(id)]));
    setArrastre({ ids: mueve, bordes, x0: e.clientX, y0: e.clientY, desde, ahora: desde, movio: false });
  };
  const mover = (e: React.PointerEvent) => {
    if (!arrastre) return;
    const k = escala();
    const dx = (e.clientX - arrastre.x0) / k;
    const dy = (e.clientY - arrastre.y0) / k;
    const dc = Math.round(dx / pasoX);
    const df = Math.round(dy / pasoY);
    let ahora: Record<string, Ubicacion>;
    if (arrastre.bordes) {
      const id = arrastre.ids[0];
      ahora = { [id]: ubicacionArrastrada(arrastre.desde[id], dc, df, arrastre.bordes) };
    } else {
      const movidos = moverJuntos(arrastre.ids.map((id) => arrastre.desde[id]), dc, df);
      ahora = Object.fromEntries(arrastre.ids.map((id, i) => [id, movidos[i]]));
    }
    setArrastre({ ...arrastre, ahora, movio: arrastre.movio || Math.hypot(dx, dy) > 4 });
  };
  const soltar = () => {
    if (!arrastre) return;
    const cambiados = Object.fromEntries(Object.entries(arrastre.ahora).filter(([id, u]) => !igual(u, arrastre.desde[id])));
    if (Object.keys(cambiados).length) cambiar(opsUbicar(cambiados));
    setArrastre(null);
  };

  // Con el teclado: flechas mueven lo elegido; con Mayúscula, cambian el
  // tamaño; Enter lleva a editarlo; Supr lo quita.
  const teclear = (e: React.KeyboardEvent, pieza: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      editar(pieza);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const lista = elegidos.length ? elegidos : [bloqueDe(pieza)].filter((b): b is Bloque => Boolean(b));
      quitar.pedir(lista, () => onSeleccionar(null));
      return;
    }
    const pasos: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const paso = pasos[e.key];
    if (!paso) {
      if (e.key === 'Escape') onSeleccionar(null);
      return;
    }
    e.preventDefault();
    const mueve = seleccion.length ? seleccion : [pieza];
    if (mueve.some(fijo)) return;
    let nuevos: Record<string, Ubicacion>;
    if (e.shiftKey) {
      nuevos = { [pieza]: ubicacionArrastrada(lugarDe(pieza), paso[0], paso[1], { izq: false, der: true, arr: false, aba: true }) };
    } else {
      const movidos = moverJuntos(mueve.map(lugarDe), paso[0], paso[1]);
      nuevos = Object.fromEntries(mueve.map((id, i) => [id, movidos[i]]));
    }
    const cambiados = Object.fromEntries(Object.entries(nuevos).filter(([id, u]) => !igual(u, lugarDe(id))));
    if (Object.keys(cambiados).length) cambiar(opsUbicar(cambiados), `teclas-${mueve.join(',')}`);
  };

  // Acciones de la barra de lo elegido (sobre los bloques; el título no se agrupa ni se quita).
  const todosFijos = elegidos.length > 0 && elegidos.every((b) => b.fijo);
  const unGrupo = elegidos.length > 1 && Boolean(elegidos[0].grupo) && elegidos.every((b) => b.grupo === elegidos[0].grupo);
  const fijar = () => cambiar(elegidos.map((b): Operacion => ({ op: 'bloque.fijo', bloque: b.id, valor: !todosFijos })));
  const agrupar = () => {
    const grupo = unGrupo ? null : nuevoGrupo();
    cambiar(elegidos.map((b): Operacion => ({ op: 'bloque.grupo', bloque: b.id, valor: grupo })));
  };
  /** Al frente (encima de todo) o al fondo (detrás de todo), conservando su orden. */
  const capa = (alFrente: boolean) => {
    const resto = diapositiva.bloques.filter((b) => !seleccion.includes(b.id));
    const mios = diapositiva.bloques.filter((b) => seleccion.includes(b.id));
    const orden = alFrente ? [...resto, ...mios] : [...mios, ...resto];
    if (orden.every((b, i) => b.id === diapositiva.bloques[i].id)) return;
    cambiar(mios.map((b): Operacion => {
      const i = orden.indexOf(b);
      return { op: 'bloque.mover', bloque: b.id, despues: i > 0 ? orden[i - 1].id : null };
    }));
  };

  const fantasmas = arrastre?.movio ? Object.values(arrastre.ahora).map(cajaDe) : [];
  // Marco alrededor de todo lo elegido, cuando son varios.
  const marcoGrupo = seleccion.length > 1 && !arrastre ? (() => {
    const cs = seleccion.map((id) => cajas[id]).filter(Boolean);
    if (!cs.length) return null;
    const x = Math.min(...cs.map((c) => c.x)) - 12;
    const y = Math.min(...cs.map((c) => c.y)) - 12;
    return { x, y, w: Math.max(...cs.map((c) => c.x + c.w)) + 12 - x, h: Math.max(...cs.map((c) => c.y + c.h)) + 12 - y };
  })() : null;
  const claseBoton = 'flex h-[26px] items-center justify-center gap-1 rounded-full bg-white text-[13px] font-semibold text-tinta shadow ring-1 ring-linea-fuerte hover:bg-tinte';
  const ayuda = 'Arrastra para moverlo; tira de cualquier borde o esquina para cambiar el tamaño; doble clic o Enter para editarlo; Mayúscula y clic para elegir varios; flechas para moverlo, Mayúscula y flechas para cambiar el tamaño.';

  return (
    <div
      ref={raiz}
      className="absolute inset-0 z-10 select-none"
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={() => setArrastre(null)}
      onPointerDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onSeleccionar(null); } }}
    >
      {/* La cuadrícula, mientras se arrastra. */}
      {arrastre && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: cuerpo.x - MEDIO_X,
            top: cuerpo.y - MEDIO_Y,
            width: cuerpo.w + 2 * MEDIO_X,
            height: cuerpo.h + 2 * MEDIO_Y,
            // Líneas finas en cada casilla y más marcadas cada 4.
            backgroundImage: [
              'linear-gradient(to right, rgba(212,20,90,0.22) 1px, transparent 1px)',
              'linear-gradient(to bottom, rgba(212,20,90,0.22) 1px, transparent 1px)',
              'linear-gradient(to right, rgba(212,20,90,0.08) 1px, transparent 1px)',
              'linear-gradient(to bottom, rgba(212,20,90,0.08) 1px, transparent 1px)',
            ].join(','),
            backgroundSize: `${pasoX * 4}px ${pasoY * 4}px, ${pasoX * 4}px ${pasoY * 4}px, ${pasoX}px ${pasoY}px, ${pasoX}px ${pasoY}px`,
          }}
        />
      )}

      {marcoGrupo && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-[14px] border-2 border-dashed border-primario/70"
          style={{ left: marcoGrupo.x, top: marcoGrupo.y, width: marcoGrupo.w, height: marcoGrupo.h }}
        />
      )}

      {piezas.map((pz) => {
        const caja = cajas[pz.id];
        if (!caja) return null;
        const principal = seleccionado === pz.id;
        const elegido = seleccion.includes(pz.id);
        const esFijo = fijo(pz.id);
        const enArrastre = arrastre?.ids.includes(pz.id);
        const nombre = pz.numero ? `${pz.numero}. ${pz.nombre}` : pz.nombre;
        return (
          <div
            key={pz.id}
            role="button"
            tabIndex={0}
            aria-label={`${pz.numero ? `Bloque ${pz.numero}, ${pz.nombre}` : 'Título de la diapositiva'}${pz.bloque?.titulo ? `: ${pz.bloque.titulo}` : ''}${esFijo ? ' (fijo)' : ''}. ${ayuda}`}
            aria-pressed={elegido}
            onPointerDown={(e) => empezar(e, pz.id, null)}
            onDoubleClick={() => editar(pz.id)}
            onKeyDown={(e) => teclear(e, pz.id)}
            onFocus={() => { if (!elegido) onSeleccionar(pz.id); }}
            className={`group absolute rounded-[10px] outline-none transition-[box-shadow] ${esFijo ? 'cursor-pointer' : 'cursor-move'} ${
              principal ? 'z-10 shadow-[0_0_0_3px_var(--color-primario)]' : elegido ? 'z-10 shadow-[0_0_0_2px_var(--color-primario)]' : 'hover:z-10 hover:shadow-[0_0_0_2px_rgba(212,20,90,0.55)] focus-visible:shadow-[0_0_0_3px_var(--color-primario)]'
            } ${enArrastre && arrastre?.movio ? 'opacity-40' : ''}`}
            style={{ left: caja.x - 6, top: caja.y - 6, width: caja.w + 12, height: caja.h + 12 }}
          >
            {/* Al pasar por encima: su nombre y "Editar", a mano (dentro del marco, arriba). */}
            {!principal && !arrastre && (
              <span className="pointer-events-none absolute left-[8px] right-[8px] top-[8px] flex items-start justify-between gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                {caja.w > 200 ? (
                  <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primario px-2.5 py-1 text-[13px] font-semibold text-white shadow">
                    <pz.Icono size={13} aria-hidden /> {nombre}
                    {esFijo && <Lock size={12} aria-label="fijo" />}
                    {pz.bloque?.grupo && <Group size={12} aria-label="en un grupo" />}
                  </span>
                ) : <span />}
                <button
                  type="button"
                  tabIndex={-1}
                  // Al apretar (no al soltar): si no, el marco toma el foco, elige
                  // el bloque y este botón desaparece antes del clic.
                  onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); if (e.button === 0) editar(pz.id); }}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`${claseBoton} pointer-events-auto px-2.5`}
                >
                  <Pencil size={13} aria-hidden /> Editar
                </button>
              </span>
            )}
            {/* Estirar desde cualquier borde o esquina (también sin elegirlo antes). */}
            {!esFijo && !arrastre && BORDES_INVISIBLES.map((t, k) => (
              <span
                key={k}
                aria-hidden
                onPointerDown={(e) => empezar(e, pz.id, t.bordes)}
                className={`absolute ${t.clase}`}
                style={{ cursor: t.cursor }}
              />
            ))}
            {principal && !esFijo && TIRADORES.map((t) => (
              <span
                key={t.nombre}
                aria-hidden
                title={`Tirar del ${t.nombre} para cambiar el tamaño`}
                onPointerDown={(e) => empezar(e, pz.id, t.bordes)}
                className={`absolute h-[16px] w-[16px] rounded-[4px] border-2 border-primario bg-white shadow ${t.clase}`}
                style={{ cursor: t.cursor }}
              />
            ))}
          </div>
        );
      })}

      {/* Barra de lo elegido: arriba a la derecha del principal (como antes), o a la izquierda / abajo si no hay lugar. */}
      {(() => {
        const pz = seleccionado ? piezas.find((x) => x.id === seleccionado) : undefined;
        const caja = pz && cajas[pz.id];
        if (!pz || !caja || arrastre || !seleccion.includes(pz.id)) return null;
        const arriba = caja.y - 6 - 36 >= 0;
        const aLaDerecha = caja.x + caja.w > 470;
        const b = pz.bloque;
        return (
          <div
            className="absolute z-20 flex items-center gap-1 whitespace-nowrap"
            style={{
              top: arriba ? caja.y - 6 - 34 : caja.y + caja.h + 12,
              ...(aLaDerecha ? { right: 1280 - (caja.x + caja.w + 6) } : { left: caja.x - 6 }),
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="flex h-[26px] items-center gap-1.5 rounded-full bg-primario px-2.5 text-[13px] font-semibold text-white shadow">
              <pz.Icono size={13} aria-hidden /> {pz.numero ? `${pz.numero}. ${pz.nombre}` : pz.nombre}
              {b?.fijo && <Lock size={12} aria-label="fijo" />}
              {b?.grupo && <Group size={12} aria-label="en un grupo" />}
            </span>
            {seleccion.length > 1 && <span className="flex h-[26px] items-center rounded-full bg-tinta px-2.5 text-[12px] font-semibold text-white">{seleccion.length} elegidos</span>}
            <button type="button" onClick={() => irAEditar(pz.id)} className={`${claseBoton} px-2.5`}>
              <Pencil size={13} aria-hidden /> Editar
            </button>
            {elegidos.length > 1 && (
              <button type="button" onClick={agrupar} title={unGrupo ? 'Desagrupar' : 'Agrupar: se eligen y se mueven juntos'} className={`${claseBoton} px-2.5`}>
                {unGrupo ? <><Ungroup size={13} aria-hidden /> Desagrupar</> : <><Group size={13} aria-hidden /> Agrupar</>}
              </button>
            )}
            {elegidos.length > 0 && (
              <>
                <button type="button" onClick={fijar} title={todosFijos ? 'Soltar: se puede volver a mover' : 'Fijar: que no se mueva al arrastrar'} aria-label={todosFijos ? 'Soltar' : 'Fijar'} className={`${claseBoton} w-[26px] ${todosFijos ? 'text-primario' : ''}`}>
                  {todosFijos ? <Lock size={13} aria-hidden /> : <LockOpen size={13} aria-hidden />}
                </button>
                <button type="button" onClick={() => capa(true)} title="Traer al frente (encima de los demás)" aria-label="Traer al frente" className={`${claseBoton} w-[26px]`}>
                  <BringToFront size={13} aria-hidden />
                </button>
                <button type="button" onClick={() => capa(false)} title="Enviar al fondo (detrás de los demás)" aria-label="Enviar al fondo" className={`${claseBoton} w-[26px]`}>
                  <SendToBack size={13} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={elegidos.length > 1 ? `Quitar los ${elegidos.length} bloques` : `Quitar el bloque ${pz.numero ?? ''}`}
                  title="Quitar (de este mes, de algunos o de todos)"
                  onClick={() => quitar.pedir(elegidos, () => onSeleccionar(null))}
                  className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white text-[#8E1015] shadow ring-1 ring-linea-fuerte hover:bg-[#FDECEC]"
                >
                  <Trash2 size={13} aria-hidden />
                </button>
              </>
            )}
          </div>
        );
      })()}

      {fantasmas.map((f, i) => (
        <div
          key={i}
          className="pointer-events-none absolute rounded-[10px] border-2 border-dashed border-primario bg-primario/10"
          style={{ left: f.x, top: f.y, width: f.w, height: f.h }}
        />
      ))}
      {quitar.dialogo}
    </div>
  );
}

/** Barra "Insertar" sobre la diapositiva. */
export function BarraInsertar({ onInsertar }: { onInsertar: (tipo: Bloque['tipo']) => void }) {
  const tipos: Bloque['tipo'][] = ['texto', 'grafico', 'tabla', 'cifras', 'tarjetas', 'imagen', 'figura'];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[14px]">
      <span className="mr-1 font-semibold text-tinta">Insertar:</span>
      {tipos.map((t) => {
        const Icono = ICONOS_BLOQUE[t];
        return (
          <button
            key={t}
            type="button"
            onClick={() => onInsertar(t)}
            className="flex h-8 items-center gap-1.5 rounded-full border border-linea-fuerte bg-white px-3 text-tinta hover:bg-tinte"
          >
            <Icono size={15} aria-hidden /> {t === 'texto' ? 'Cuadro de texto' : NOMBRES[t]}
          </button>
        );
      })}
    </div>
  );
}
