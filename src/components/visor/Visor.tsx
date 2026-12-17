'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Columns2, EyeOff, History, Maximize, Move, Pencil, Redo2, RotateCcw, Undo2, Users, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Diapositiva } from '@/components/diapositivas/Diapositiva';
import { Editando } from '@/components/bloques/graficoComun';
import { EstadoGuardado } from '@/components/editor/EstadoGuardado';
import { usarEdicion } from '@/components/editor/usarEdicion';
import { TOPES } from '@/lib/edicion/validar';
import type { DestinoExcel } from '@/lib/excel/cargar';
import { Logo } from '@/components/Logo';
import { mesAnterior, nombrePeriodo } from '@/lib/periodos';
import { variablesTema } from '@/lib/tema';
import type { Bloque, IdPeriodo, Presentacion } from '@/lib/tipos';
import { BarraMeses } from './BarraMeses';
import { Lienzo } from './Lienzo';
import { MenuMas } from './MenuMas';
import { BarraInsertar, MoverBloques } from '@/components/editor/MoverBloques';
import { opsModo } from '@/components/editor/EditorEstilo';
import { modoZona } from '@/lib/encabezado';
import { opsInsertarBloque } from '@/lib/edicion/plantillas';
import { ListaDiapositivas } from './ListaDiapositivas';

// El panel y el editor de datos solo se descargan al entrar a editar.
const PanelEdicion = dynamic(() => import('@/components/editor/PanelEdicion').then((m) => m.PanelEdicion), { ssr: false });
const EditorDatos = dynamic(() => import('@/components/editor/EditorDatos').then((m) => m.EditorDatos), { ssr: false });
// La ventana de Excel (y el lector) solo se descargan al abrirla.
const CargarExcel = dynamic(() => import('@/components/editor/CargarExcel').then((m) => m.CargarExcel), { ssr: false });
const CargarLibro = dynamic(() => import('@/components/editor/CargarLibro').then((m) => m.CargarLibro), { ssr: false });

interface Props {
  presentacion: Presentacion;
  /** Revisión con la que se cargó la página. */
  revision: number;
  /** Si se muestra el botón "Editar". */
  editable: boolean;
  indiceInicial: number;
  periodoInicial: IdPeriodo;
  /** Abrir comparando: true (con el mes anterior) o el mes con el que comparar. */
  compararInicial?: boolean | IdPeriodo;
  /** Se está viendo una copia del historial, no la presentación actual. */
  copia?: { id: number; etiqueta: string; restaurable: boolean };
}

export function Visor({ presentacion: inicial, revision, editable: puedeEditar, indiceInicial, periodoInicial, compararInicial = false, copia }: Props) {
  // La presentación que se dibuja es la del estado de edición: trae aplicados
  // los cambios locales, aunque todavía se estén guardando.
  const [editando, setEditando] = useState(false);
  const edicion = usarEdicion(inicial, revision, { seguir: !copia, editando });
  const editable = puedeEditar && !copia;
  const { presentacion, cambiar, deshacer, rehacer } = edicion;
  const { diapositivas, periodos, tema } = presentacion;
  const total = diapositivas.length;

  const [indiceElegido, setIndice] = useState(indiceInicial);
  // Otra persona pudo quitar diapositivas o meses mientras tanto.
  const indice = Math.min(indiceElegido, total - 1);
  const [periodoElegido, setPeriodo] = useState(periodoInicial);
  const periodo = periodos.includes(periodoElegido) ? periodoElegido : periodos[periodos.length - 1];

  // Comparar con otro mes: por defecto el anterior al que se está viendo.
  const [comparando, setComparando] = useState(Boolean(compararInicial));
  const [comparadoElegido, setComparado] = useState<IdPeriodo | null>(typeof compararInicial === 'string' ? compararInicial : null);
  const comparado = comparadoElegido && comparadoElegido !== periodo && periodos.includes(comparadoElegido)
    ? comparadoElegido
    : mesAnterior(periodos, periodo);
  /** Diapositiva a la que ir en cuanto aparezca (al agregar, duplicar o quitar). */
  const [irA, setIrA] = useState<string | null>(null);
  useEffect(() => {
    if (!irA) return;
    const destino = diapositivas.findIndex((d) => d.id === irA);
    if (destino >= 0) setIndice(destino);
    setIrA(null);
  }, [irA, diapositivas]);
  /** Conjunto de datos abierto en el editor de datos. */
  const [datosAbiertos, setDatosAbiertos] = useState<string | null>(null);
  /** Ventana de carga desde Excel abierta. */
  const [excel, setExcel] = useState<DestinoExcel | null>(null);
  const [presentando, setPresentando] = useState(false);
  const [controles, setControles] = useState(true);
  const raiz = useRef<HTMLDivElement>(null);
  // Zoom sobre el tamaño que cabe (1). Ver "Zoom" en PLAN.md.
  const [zoom, setZoom] = useState(1);
  const lienzo = useRef<HTMLDivElement>(null);
  const acercar = useCallback(() => setZoom((z) => PASOS_ZOOM.find((p) => p > z + 0.01) ?? ZOOM_MAXIMO), []);
  const alejar = useCallback(() => setZoom((z) => [...PASOS_ZOOM].reverse().find((p) => p < z - 0.01) ?? ZOOM_MINIMO), []);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);

  // Al presentar se saltan las ocultas; al ver o editar se pasa por todas.
  const visibles = diapositivas.flatMap((d, i) => (d.oculta ? [] : [i]));
  const numeroDe = (i: number) => (diapositivas[i]?.oculta ? 0 : visibles.indexOf(i) + 1);
  const saltarOcultas = presentando;
  const ir = useCallback((destino: number) => setIndice(Math.min(Math.max(destino, 0), total - 1)), [total]);
  const anterior = useCallback(() => setIndice((i) => {
    const actual = Math.min(i, total - 1);
    if (!saltarOcultas) return Math.max(actual - 1, 0);
    for (let j = actual - 1; j >= 0; j--) if (!diapositivas[j].oculta) return j;
    return actual;
  }), [total, saltarOcultas, diapositivas]);
  const siguiente = useCallback(() => setIndice((i) => {
    const actual = Math.min(i, total - 1);
    if (!saltarOcultas) return Math.min(actual + 1, total - 1);
    for (let j = actual + 1; j < total; j++) if (!diapositivas[j].oculta) return j;
    return actual;
  }), [total, saltarOcultas, diapositivas]);
  // Si se empieza a presentar parado en una oculta, se va a la siguiente que se vea.
  useEffect(() => {
    if (!presentando || !diapositivas[indice]?.oculta || !visibles.length) return;
    setIndice(visibles.find((j) => j > indice) ?? visibles[visibles.length - 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentando]);
  /** Bloque elegido en la diapositiva, para moverlo (ver MoverBloques). */
  const [bloqueElegido, setBloqueElegido] = useState<string | null>(null);
  useEffect(() => setBloqueElegido(null), [indice, editando]);
  const insertar = (tipo: Bloque['tipo']) => {
    const r = opsInsertarBloque(presentacion, diapositivas[indice].id, tipo, periodo);
    if (!r) return;
    cambiar(r.ops);
    setBloqueElegido(r.bloque.id);
    setTimeout(() => document.getElementById(`editor-bloque-${r.bloque.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };
  const ocultar = useCallback((id: string, oculta: boolean) => cambiar({ op: 'diapositiva.oculta', diapositiva: id, valor: oculta }), [cambiar]);

  // El enlace siempre refleja la diapositiva y el mes, para poder compartirlo.
  useEffect(() => {
    const parametros = new URLSearchParams({ d: String(indice + 1), mes: periodo });
    if (comparando) parametros.set('comparar', comparadoElegido && comparado === comparadoElegido ? comparado : 'anterior');
    window.history.replaceState(null, '', `?${parametros}`);
  }, [indice, periodo, comparando, comparado, comparadoElegido]);

  const alternarComparar = useCallback(() => {
    setComparando((v) => !v);
    setComparado(null);
  }, []);

  const presentar = useCallback(() => {
    setDatosAbiertos(null);
    setExcel(null);
    setPresentando(true);
    // En iPhone no existe pantalla completa para páginas; ahí la presentación
    // ocupa toda la ventana del navegador.
    raiz.current?.requestFullscreen?.().catch(() => {});
  }, []);

  const salir = useCallback(() => {
    setPresentando(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    const alCambiar = () => {
      if (!document.fullscreenElement) setPresentando(false);
    };
    document.addEventListener('fullscreenchange', alCambiar);
    return () => document.removeEventListener('fullscreenchange', alCambiar);
  }, []);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement | null;
      // La ventana de Excel no cambia nada hasta "Cargar": ahí no hay atajos.
      if (excel) return;
      // Deshacer y rehacer valen también dentro de los campos: el deshacer
      // propio del navegador no sabe de lo que ya se guardó.
      if (editando && (e.metaKey || e.ctrlKey) && !e.altKey) {
        const tecla = e.key.toLowerCase();
        if (tecla === 'z' || tecla === 'y') {
          e.preventDefault();
          if (tecla === 'y' || e.shiftKey) rehacer(); else deshacer();
          return;
        }
      }
      // Con el editor de datos abierto, las teclas son de la cuadrícula.
      if (datosAbiertos) return;
      // Las flechas sobre un bloque elegido en la diapositiva lo mueven (MoverBloques).
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey || destino?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Espacio y Enter sobre un botón deben accionar el botón, no pasar de diapositiva.
      const enBoton = Boolean(destino?.closest('button, a'));
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !enBoton)) { e.preventDefault(); siguiente(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); anterior(); }
      else if (e.key === 'Home') { e.preventDefault(); ir(0); }
      else if (e.key === 'End') { e.preventDefault(); ir(total - 1); }
      else if (e.key === 'f' || e.key === 'F') { if (presentando) salir(); else presentar(); }
      else if (e.key === 'c' || e.key === 'C') alternarComparar();
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); acercar(); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); alejar(); }
      else if (e.key === '0') { e.preventDefault(); setZoom(1); }
      else if (e.key === 'Escape' && presentando) salir();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [anterior, siguiente, ir, total, presentando, presentar, salir, editando, datosAbiertos, excel, deshacer, rehacer, alternarComparar, acercar, alejar]);

  // Ctrl + rueda (o pellizcar el panel táctil, que llega igual) sobre la
  // diapositiva: zoom de la diapositiva, no de toda la página.
  useEffect(() => {
    const alRodarZoom = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (!(e.target as HTMLElement | null)?.closest?.('[data-vp-lienzo]')) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      setZoom((z) => Math.min(ZOOM_MAXIMO, Math.max(ZOOM_MINIMO, Math.round(z * Math.exp(-delta * 0.01) * 100) / 100)));
    };
    window.addEventListener('wheel', alRodarZoom, { passive: false });
    return () => window.removeEventListener('wheel', alRodarZoom);
  }, []);
  // Al entrar o salir de la presentación se vuelve a ver completa.
  useEffect(() => setZoom(1), [presentando]);

  // En modo presentación los controles aparecen al mover el mouse o tocar la
  // pantalla y se esconden solos.
  const mostrarControles = useCallback(() => {
    setControles(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setControles(false), 2800);
  }, []);

  useEffect(() => {
    if (presentando) mostrarControles();
    return () => { if (temporizador.current) clearTimeout(temporizador.current); };
  }, [presentando, mostrarControles]);

  const alTocar = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    toque.current = { x: t.clientX, y: t.clientY };
  };
  const alSoltar = (e: React.TouchEvent) => {
    if (!toque.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - toque.current.x;
    const dy = t.clientY - toque.current.y;
    toque.current = null;
    // Con zoom, deslizar recorre la diapositiva.
    if (zoom > 1) return;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) siguiente(); else anterior();
    } else if (presentando && Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) * 1.5 && !dentroDeDesplazable(e.target, dy > 0 ? -1 : 1, 'y')) {
      // Al presentar también hacia arriba o abajo, como pasar páginas.
      if (dy < 0) siguiente(); else anterior();
    }
  };

  // Al presentar: la rueda del mouse o el panel táctil (arriba, abajo o a los
  // lados) pasan de diapositiva. Un gesto pasa una sola: el panel táctil sigue
  // mandando movimiento un rato después de soltar.
  const rueda = useRef({ acumulado: 0, bloqueada: false, temporizador: null as ReturnType<typeof setTimeout> | null });
  const alRodar = (e: React.WheelEvent) => {
    // Con zoom, la rueda recorre la diapositiva; Ctrl + rueda es el zoom.
    if (zoom > 1 || e.ctrlKey || e.metaKey) return;
    const r = rueda.current;
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const delta = horizontal ? e.deltaX : e.deltaY;
    // Si la rueda cae sobre una tabla que todavía se puede desplazar, se desplaza la tabla.
    if (dentroDeDesplazable(e.target, Math.sign(delta), horizontal ? 'x' : 'y')) return;
    if (r.temporizador) clearTimeout(r.temporizador);
    r.temporizador = setTimeout(() => { r.bloqueada = false; r.acumulado = 0; }, 260);
    if (r.bloqueada) return;
    r.acumulado += e.deltaMode === 1 ? delta * 16 : delta;
    if (Math.abs(r.acumulado) < 45) return;
    if (r.acumulado > 0) siguiente(); else anterior();
    r.bloqueada = true;
    r.acumulado = 0;
  };

  // Arrastrar con el mouse, como deslizar con el dedo.
  // Con zoom, arrastrar mueve la vista por la diapositiva en vez de pasarla.
  const arrastre = useRef<{ x: number; y: number; izquierda: number; arriba: number; mover: boolean } | null>(null);
  const alApretar = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('button, a, select, input, label')) return;
    const el = lienzo.current;
    arrastre.current = { x: e.clientX, y: e.clientY, izquierda: el?.scrollLeft ?? 0, arriba: el?.scrollTop ?? 0, mover: zoom > 1 };
  };
  const alMoverPuntero = (e: React.PointerEvent) => {
    const a = arrastre.current;
    const el = lienzo.current;
    if (!a?.mover || !el) return;
    el.scrollLeft = a.izquierda - (e.clientX - a.x);
    el.scrollTop = a.arriba - (e.clientY - a.y);
  };
  const alLevantar = (e: React.PointerEvent) => {
    const inicio = arrastre.current;
    arrastre.current = null;
    if (!inicio || inicio.mover || e.pointerType !== 'mouse') return;
    const dx = e.clientX - inicio.x;
    const dy = e.clientY - inicio.y;
    const [mayor, menor] = Math.abs(dx) >= Math.abs(dy) ? [dx, dy] : [dy, dx];
    if (Math.abs(mayor) < 80 || Math.abs(mayor) < Math.abs(menor) * 1.5) return;
    // Arrastrar hacia la izquierda o hacia arriba lleva a la siguiente.
    if (mayor < 0) siguiente(); else anterior();
  };

  const estiloTema = variablesTema(tema) as React.CSSProperties;

  // Al editar se ven los bloques que no tienen nada en este mes, para llenarlos.
  const diapositiva = (
    <div key={diapositivas[indice].id} className="aparecer h-full w-full">
      <Editando.Provider value={editando && !presentando}>
        <Diapositiva presentacion={presentacion} diapositiva={diapositivas[indice]} periodo={periodo} numero={numeroDe(indice)} />
      </Editando.Provider>
    </div>
  );

  const otraDiapositiva = (mes: IdPeriodo) => (
    <div key={`${diapositivas[indice].id}-${mes}`} className="aparecer h-full w-full">
      <Diapositiva presentacion={presentacion} diapositiva={diapositivas[indice]} periodo={mes} numero={numeroDe(indice)} />
    </div>
  );

  /** Las dos diapositivas, la del mes más antiguo a la izquierda (o arriba). */
  const vistaComparada = (oscuro: boolean) => {
    const elegir = (
      <label className="inline-flex items-center gap-1.5">
        <span className="sr-only">Mes con el que comparar</span>
        <select
          value={comparado ?? ''}
          onChange={(e) => setComparado(e.target.value || null)}
          className={`h-8 rounded-full px-2.5 text-sm font-semibold ${oscuro ? 'bg-white/12 text-white' : 'border border-linea-fuerte bg-white text-tinta'}`}
        >
          {!comparado && <option value="">Elige un mes</option>}
          {periodos.filter((p) => p !== periodo).map((p) => <option key={p} value={p} className="text-tinta">{nombrePeriodo(p)}</option>)}
        </select>
      </label>
    );
    const panelOtro = (
      <PanelMes key="otro" titulo={elegir} nota={comparado && comparado === mesAnterior(periodos, periodo) ? 'mes anterior' : undefined} oscuro={oscuro}>
        {comparado ? (
          <Lienzo marco={!oscuro}>{otraDiapositiva(comparado)}</Lienzo>
        ) : (
          <p className={`flex h-full items-center justify-center px-6 text-center ${oscuro ? 'text-white/80' : 'text-tinta-suave'}`}>
            No hay un mes anterior a {nombrePeriodo(periodo)}. Elige otro mes para comparar.
          </p>
        )}
      </PanelMes>
    );
    const panelActual = (
      <PanelMes key="actual" titulo={<span className="font-semibold">{nombrePeriodo(periodo)}</span>} nota="el que estás viendo" oscuro={oscuro} destacado>
        <Lienzo marco={!oscuro}>{diapositiva}</Lienzo>
      </PanelMes>
    );
    const primeroElOtro = !comparado || comparado < periodo;
    return (
      <div className={`flex h-full w-full gap-4 ${oscuro ? 'flex-row px-6 pb-20 pt-6' : 'flex-col lg:flex-row lg:gap-6'}`}>
        {primeroElOtro ? [panelOtro, panelActual] : [panelActual, panelOtro]}
      </div>
    );
  };

  if (presentando) {
    return (
      <div
        ref={raiz}
        style={estiloTema}
        className={`fixed inset-0 z-50 select-none ${comparando ? 'bg-tinta' : 'bg-white'} ${controles ? '' : 'cursor-none'}`}
        onMouseMove={mostrarControles}
        onTouchStart={(e) => { mostrarControles(); alTocar(e); }}
        onTouchEnd={alSoltar}
        onWheel={alRodar}
        onPointerDown={alApretar}
        onPointerMove={alMoverPuntero}
        onPointerUp={alLevantar}
      >
        {comparando ? vistaComparada(true) : <Lienzo ref={lienzo} marco={false} zoom={zoom}>{diapositiva}</Lienzo>}
        <div
          className={`absolute inset-x-0 bottom-4 flex justify-center px-3 transition-opacity duration-200 focus-within:opacity-100 ${controles ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          <div className="flex items-center gap-1 rounded-full bg-tinta/92 p-1.5 text-white shadow-lg">
            <BotonRedondo etiqueta="Diapositiva anterior" onClick={anterior} inactivo={indice === 0} oscuro><ChevronLeft size={20} /></BotonRedondo>
            <span className="min-w-16 text-center text-sm">{diapositivas[indice]?.oculta ? 'Oculta' : `${visibles.indexOf(indice) + 1} de ${visibles.length}`}</span>
            <BotonRedondo etiqueta="Diapositiva siguiente" onClick={siguiente} inactivo={indice === total - 1} oscuro><ChevronRight size={20} /></BotonRedondo>
            {!comparando && <ControlZoom zoom={zoom} onAlejar={alejar} onAcercar={acercar} onAjustar={() => setZoom(1)} oscuro />}
            <label className="ml-1">
              <span className="sr-only">Mes</span>
              <select
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
                className="h-9 rounded-full bg-white/12 px-3 text-sm text-white hover:bg-white/20"
              >
                {periodos.map((p) => <option key={p} value={p} className="text-tinta">{nombrePeriodo(p)}</option>)}
              </select>
            </label>
            <BotonRedondo etiqueta="Salir de la presentación" onClick={salir} oscuro><X size={20} /></BotonRedondo>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={raiz} style={estiloTema} className="flex h-dvh flex-col bg-fondo-app">
      <header className="shrink-0 border-b border-linea bg-white">
        <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
          <Link href="/" title="Todas las presentaciones" className="shrink-0 rounded-lg">
            <Logo alto={36} src={tema.logo} />
          </Link>
          {editando ? (
            <NombreEditable nombre={presentacion.nombre} onCambiar={(valor) => cambiar({ op: 'presentacion.nombre', valor })} />
          ) : (
            <h1 className="min-w-0 truncate text-lg font-semibold">{presentacion.nombre}</h1>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {editando && (
              <div className="hidden items-center gap-1 lg:flex">
                {edicion.otros > 0 && (
                  <span className="flex items-center gap-1.5 rounded-full bg-[#E8F1FB] px-2.5 py-1 text-[13px] font-semibold text-[#1F5E9E]" title="Lo que guarden se ve aquí en unos segundos. Si los dos cambian lo mismo, queda el último cambio.">
                    <Users size={14} aria-hidden /> {edicion.otros === 1 ? 'Otra persona' : `${edicion.otros} personas más`} editando
                  </span>
                )}
                <EstadoGuardado estado={edicion.estado} detalle={edicion.error} />
                <span className="mx-1 h-6 w-px bg-linea" aria-hidden />
                <BotonRedondo etiqueta="Deshacer (Ctrl+Z)" onClick={deshacer} inactivo={!edicion.puedeDeshacer}><Undo2 size={18} /></BotonRedondo>
                <BotonRedondo etiqueta="Rehacer (Ctrl+Y)" onClick={rehacer} inactivo={!edicion.puedeRehacer}><Redo2 size={18} /></BotonRedondo>
              </div>
            )}
            {editable && (
              <button
                type="button"
                onClick={() => setEditando((valor) => !valor)}
                aria-pressed={editando}
                title={editando ? 'Terminar de editar' : 'Editar la presentación'}
                className="hidden h-10 shrink-0 items-center gap-2 rounded-full border border-linea-fuerte bg-white px-4 font-semibold text-tinta transition-colors hover:bg-tinte lg:flex"
              >
                {editando ? <Check size={18} aria-hidden /> : <Pencil size={17} aria-hidden />}
                {editando ? 'Listo' : 'Editar'}
              </button>
            )}
          <button
            type="button"
            onClick={alternarComparar}
            aria-pressed={comparando}
            aria-label="Comparar con otro mes"
            title="Comparar con el mes anterior u otro mes (tecla C)"
            className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-3 font-semibold transition-colors ${comparando ? 'border-primario bg-tinte text-primario' : 'border-linea-fuerte bg-white text-tinta hover:bg-tinte'}`}
          >
            <Columns2 size={18} aria-hidden />
            <span className="hidden md:inline">Comparar</span>
          </button>
          {!copia && <MenuMas id={presentacion.id} periodo={periodo} numero={indice + 1} historial={editable} />}
          <button
            type="button"
            onClick={presentar}
            aria-label="Presentar"
            title="Presentar en pantalla completa (tecla F)"
            className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-primario px-3 font-semibold text-white transition-[filter] hover:brightness-90 sm:px-4"
          >
            <Maximize size={18} aria-hidden />
            <span className="hidden sm:inline">Presentar</span>
          </button>
          </div>
        </div>
        <BarraMeses periodos={periodos} actual={periodo} onCambiar={setPeriodo} />
        {copia && <AvisoCopia presentacion={presentacion.id} copia={copia} />}
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Al editar en pantallas medianas la lista cede su sitio al panel. */}
        <aside aria-label="Diapositivas" className={`hidden w-72 shrink-0 overflow-y-auto border-r border-linea bg-white ${comparando ? '' : editando ? 'xl:block' : 'lg:block'}`}>
          <ListaDiapositivas diapositivas={diapositivas} indice={indice} periodo={periodo} onIr={ir} onOcultar={editable ? ocultar : undefined} />
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          {editando && !comparando && diapositivas[indice].tipo === 'contenido' && (
            <div className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 lg:mx-8">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <BarraInsertar onInsertar={insertar} />
                {/* Hoja libre (2026-12-17): todo, también el título, a cualquier lugar de la hoja. */}
                {(() => {
                  const d = diapositivas[indice];
                  const libre = modoZona(d) === 'hoja';
                  return (
                    <button
                      type="button"
                      aria-pressed={libre}
                      title={libre ? 'Volver a la hoja normal (el título arriba); nada se mueve de lugar' : 'Mover todo a cualquier lugar de la hoja, también el título; nada se mueve de lugar'}
                      onClick={() => cambiar(opsModo(presentacion, d, libre ? 'cerrada' : 'hoja'))}
                      className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[14px] ${libre ? 'border-primario bg-tinte font-semibold text-primario' : 'border-linea-fuerte bg-white text-tinta hover:bg-tinte'}`}
                    >
                      <Move size={15} aria-hidden /> {libre ? 'Hoja libre' : 'Liberar hoja'}
                    </button>
                  );
                })()}
              </div>
              <p className="text-[13px] text-tinta-suave">Arrastra para mover; tira de cualquier borde para estirar; doble clic o &quot;Editar&quot; para editarlo.</p>
            </div>
          )}
          <div className="relative m-3 min-h-0 flex-1 lg:mx-8 lg:mt-7" onTouchStart={alTocar} onTouchEnd={alSoltar}>
            {comparando ? vistaComparada(false) : (
              <Lienzo ref={lienzo} zoom={zoom}>
                {editando && diapositivas[indice].tipo === 'contenido' ? (
                  <div className="relative h-full w-full">
                    {diapositiva}
                    <MoverBloques
                      presentacion={presentacion}
                      diapositiva={diapositivas[indice]}
                      periodo={periodo}
                      seleccionado={bloqueElegido}
                      onSeleccionar={setBloqueElegido}
                      cambiar={cambiar}
                    />
                  </div>
                ) : diapositiva}
              </Lienzo>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-center gap-2 pb-3 lg:pb-5">
            <BotonRedondo etiqueta="Diapositiva anterior" onClick={anterior} inactivo={indice === 0}><ChevronLeft size={20} /></BotonRedondo>
            <span className="min-w-20 text-center text-sm text-tinta-suave">{indice + 1} de {total}</span>
            {diapositivas[indice]?.oculta && (
              <span className="flex items-center gap-1.5 rounded-full bg-tinte px-3 py-1 text-[13px] font-semibold text-primario">
                <EyeOff size={14} aria-hidden /> Oculta al presentar
                {editable && (
                  <button type="button" onClick={() => ocultar(diapositivas[indice].id, false)} className="ml-1 underline underline-offset-2 hover:text-tinta">Mostrar</button>
                )}
              </span>
            )}
            <BotonRedondo etiqueta="Diapositiva siguiente" onClick={siguiente} inactivo={indice === total - 1}><ChevronRight size={20} /></BotonRedondo>
            {!comparando && <span className="ml-2 hidden sm:flex"><ControlZoom zoom={zoom} onAlejar={alejar} onAcercar={acercar} onAjustar={() => setZoom(1)} /></span>}
          </div>
          <div className={editando ? 'xl:hidden' : 'lg:hidden'}>
            <ListaDiapositivas diapositivas={diapositivas} indice={indice} periodo={periodo} onIr={ir} horizontal />
          </div>
        </main>

        {editando && (
          <PanelEdicion
            className="hidden lg:flex"
            presentacion={presentacion}
            diapositiva={diapositivas[indice]}
            periodo={periodo}
            cambiar={cambiar}
            onEditarDatos={setDatosAbiertos}
            onCargarExcel={setExcel}
            onIrA={setIrA}
            onPeriodo={setPeriodo}
            onCerrar={() => setEditando(false)}
          />
        )}
      </div>

      {editando && datosAbiertos && (
        <EditorDatos presentacion={presentacion} conjuntoId={datosAbiertos} periodo={periodo} cambiar={cambiar} onCerrar={() => setDatosAbiertos(null)} />
      )}

      {editando && excel?.modo === 'libro' && (
        <CargarLibro presentacion={presentacion} periodo={periodo} cambiar={cambiar} onPeriodo={setPeriodo} onCerrar={() => setExcel(null)} />
      )}
      {editando && excel && excel.modo !== 'libro' && (
        <CargarExcel presentacion={presentacion} destino={excel} periodo={periodo} cambiar={cambiar} onPeriodo={setPeriodo} onCerrar={() => setExcel(null)} />
      )}

      {(edicion.error || edicion.aviso) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <div role={edicion.error ? 'alert' : 'status'} className="pointer-events-auto flex max-w-xl items-start gap-3 rounded-xl bg-tinta px-4 py-3 text-[15px] text-white shadow-lg">
            <p className="min-w-0 flex-1 leading-snug">{edicion.error ?? edicion.aviso}</p>
            <button type="button" onClick={edicion.descartarAviso} aria-label="Cerrar el aviso" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-white/15">
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Nombre de la presentación, editable en el encabezado. El nombre no puede
 * quedar vacío: mientras lo esté no se guarda y al salir vuelve el anterior.
 */
function NombreEditable({ nombre, onCambiar }: { nombre: string; onCambiar: (nombre: string) => void }) {
  const [borrador, setBorrador] = useState<string | null>(null);
  return (
    <input
      aria-label="Nombre de la presentación"
      value={borrador ?? nombre}
      maxLength={TOPES.nombre}
      onChange={(e) => {
        const valor = e.target.value;
        if (valor.trim()) {
          setBorrador(null);
          onCambiar(valor);
        } else {
          setBorrador(valor);
        }
      }}
      onBlur={() => setBorrador(null)}
      className="min-w-0 flex-1 truncate rounded-lg border border-linea-fuerte bg-white px-2.5 py-1 text-lg font-semibold hover:border-tinta-suave focus:border-primario focus:outline-none focus:ring-2 focus:ring-primario/25"
    />
  );
}

const PASOS_ZOOM = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];
const ZOOM_MINIMO = 0.5;
const ZOOM_MAXIMO = 4;

/** − 100 % +. Tocar el porcentaje vuelve a la diapositiva completa. */
function ControlZoom({ zoom, onAlejar, onAcercar, onAjustar, oscuro = false }: {
  zoom: number;
  onAlejar: () => void;
  onAcercar: () => void;
  onAjustar: () => void;
  oscuro?: boolean;
}) {
  return (
    <div role="group" aria-label="Zoom" className="flex items-center gap-0.5">
      <BotonRedondo etiqueta="Alejar (tecla −)" onClick={onAlejar} inactivo={zoom <= ZOOM_MINIMO} oscuro={oscuro}><ZoomOut size={18} /></BotonRedondo>
      <button
        type="button"
        onClick={onAjustar}
        title="Ver la diapositiva completa (tecla 0)"
        className={`h-9 min-w-14 rounded-full px-1.5 text-[13px] tabular-nums transition-colors ${oscuro ? 'hover:bg-white/15' : 'text-tinta-suave hover:bg-tinte hover:text-tinta'}`}
      >
        {Math.round(zoom * 100)} %
      </button>
      <BotonRedondo etiqueta="Acercar (tecla +)" onClick={onAcercar} inactivo={zoom >= ZOOM_MAXIMO} oscuro={oscuro}><ZoomIn size={18} /></BotonRedondo>
    </div>
  );
}

function BotonRedondo({ etiqueta, onClick, inactivo = false, oscuro = false, children }: {
  etiqueta: string;
  onClick: () => void;
  inactivo?: boolean;
  oscuro?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={inactivo}
      aria-label={etiqueta}
      title={etiqueta}
      className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-35 ${
        oscuro ? 'hover:bg-white/15 disabled:hover:bg-transparent' : 'border border-linea-fuerte bg-white hover:bg-tinte disabled:hover:bg-white'
      }`}
    >
      {children}
    </button>
  );
}

/** Un lado de la comparación: el mes arriba y la diapositiva debajo. */
function PanelMes({ titulo, nota, oscuro, destacado = false, children }: {
  titulo: React.ReactNode;
  nota?: string;
  oscuro: boolean;
  destacado?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col justify-center">
      <div className={`mb-2 flex h-9 shrink-0 items-center gap-2 text-[15px] ${oscuro ? 'text-white' : destacado ? 'text-primario' : 'text-tinta'}`}>
        {titulo}
        {nota && <span className={`text-sm ${oscuro ? 'text-white/70' : 'text-tinta-suave'}`}>{nota}</span>}
      </div>
      {/* Del alto de la diapositiva, para que el mes quede justo encima. */}
      <div className="relative aspect-video max-h-full min-h-0 w-full">{children}</div>
    </section>
  );
}

/** Franja que avisa que se está viendo una copia del historial. */
function AvisoCopia({ presentacion, copia }: { presentacion: string; copia: { id: number; etiqueta: string; restaurable: boolean } }) {
  const [estado, setEstado] = useState<'nada' | 'confirmar' | 'enviando'>('nada');
  const [error, setError] = useState<string | null>(null);
  const ruta = encodeURIComponent(presentacion);

  const restaurar = async () => {
    setEstado('enviando');
    setError(null);
    try {
      const respuesta = await fetch(`/api/presentaciones/${ruta}/versiones/${copia.id}/restaurar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const datos = (await respuesta.json().catch(() => null)) as { error?: string } | null;
      if (!respuesta.ok) throw new Error(datos?.error ?? `No se pudo (error ${respuesta.status}).`);
      window.location.href = `/p/${ruta}`;
    } catch (e) {
      setError((e as Error).message);
      setEstado('confirmar');
    }
  };

  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-linea bg-tinte px-4 py-2.5 text-[15px] lg:px-6">
      <History size={18} className="shrink-0 text-primario" aria-hidden />
      <p className="min-w-0 flex-1"><strong className="font-semibold">Estás viendo una copia del historial</strong> (no se puede editar): {copia.etiqueta}</p>
      {error && <p className="basis-full text-[#8A1C1C]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {estado === 'nada' ? (
          <>
            <a href={`/p/${ruta}/historial`} className="flex h-9 items-center gap-1.5 rounded-full border border-linea-fuerte bg-white px-3 hover:bg-white/70">
              <ArrowLeft size={16} aria-hidden /> Historial
            </a>
            {copia.restaurable && (
              <button type="button" onClick={() => setEstado('confirmar')} className="flex h-9 items-center gap-1.5 rounded-full bg-primario px-3 font-semibold text-white hover:brightness-90">
                <RotateCcw size={16} aria-hidden /> Volver a esta copia
              </button>
            )}
          </>
        ) : (
          <>
            <span>¿Seguro? Lo de ahora queda guardado en el historial.</span>
            <button type="button" disabled={estado === 'enviando'} onClick={restaurar} className="flex h-9 items-center rounded-full bg-primario px-3 font-semibold text-white hover:brightness-90 disabled:opacity-60">
              {estado === 'enviando' ? 'Restaurando…' : 'Sí, volver a esta'}
            </button>
            <button type="button" disabled={estado === 'enviando'} onClick={() => setEstado('nada')} className="flex h-9 items-center rounded-full border border-linea-fuerte bg-white px-3">Cancelar</button>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * true si `destino` está dentro de una caja con desplazamiento (una tabla
 * larga) que todavía puede moverse en ese sentido: ahí la rueda desplaza la
 * caja en vez de cambiar de diapositiva.
 */
function dentroDeDesplazable(destino: EventTarget | null, sentido: number, eje: 'x' | 'y'): boolean {
  let el = destino instanceof Element ? destino : null;
  while (el && el !== document.body) {
    const estilo = getComputedStyle(el);
    const desborde = eje === 'y' ? estilo.overflowY : estilo.overflowX;
    if (desborde === 'auto' || desborde === 'scroll') {
      const [pos, visible, total] = eje === 'y'
        ? [el.scrollTop, el.clientHeight, el.scrollHeight]
        : [el.scrollLeft, el.clientWidth, el.scrollWidth];
      if (total > visible + 1 && (sentido > 0 ? pos + visible < total - 1 : pos > 0)) return true;
    }
    el = el.parentElement;
  }
  return false;
}
