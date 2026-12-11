'use client';

// Ventana "Subir Excel con varios datos" (2026-12-11): un libro con muchas
// hojas (el que descarga la herramienta u otro) actualiza varios conjuntos de
// una vez. Para cada conjunto se propone la hoja que mejor calza; se ve qué
// cambia y se eligen cuáles cargar. Todo es un solo paso de deshacer. Ver
// "Excel: subir y descargar (2026-12-11)" en PLAN.md y src/lib/excel/actualizar.ts.
//
// El archivo se lee aquí, en el navegador; solo se guardan las filas.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, FileSpreadsheet, TriangleAlert, Upload, X } from 'lucide-react';
import { aplicarVarias, bloquesQueUsan, type Operacion } from '@/lib/edicion/operaciones';
import { mesSiguiente } from '@/lib/edicion/plantillas';
import { TOPES, validarPresentacion } from '@/lib/edicion/validar';
import { asignarHojas, cambiaAlgo, opsDePlanes, planConjunto, type PlanConjunto } from '@/lib/excel/actualizar';
import type { DestinoMes } from '@/lib/excel/cargar';
import type { Libro } from '@/lib/excel/leer';
import { nombrePeriodo } from '@/lib/periodos';
import type { IdPeriodo, Presentacion } from '@/lib/tipos';
import { BotonIcono, Casilla, CLASE_BOTON, CLASE_BOTON_PRINCIPAL, Opcion, Subtitulo } from './piezas';

interface Props {
  presentacion: Presentacion;
  periodo: IdPeriodo;
  cambiar: (ops: Operacion | Operacion[], grupo?: string) => void;
  onPeriodo: (periodo: IdPeriodo) => void;
  onCerrar: () => void;
}

const NO_CARGAR = '__no__';

export function CargarLibro({ presentacion, periodo, cambiar, onPeriodo, onCerrar }: Props) {
  const dialogo = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const [libro, setLibro] = useState<Libro | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [mes, setMes] = useState<IdPeriodo | 'nuevo'>(periodo);
  const [ajustar, setAjustar] = useState(true);
  const [combinar, setCombinar] = useState(true);
  /** Hoja elegida a mano por conjunto (null: no cargarlo). */
  const [hojas, setHojas] = useState<Record<string, string | null>>({});
  /** Conjuntos marcados para cargar; si falta, se marca solo si cambia algo. */
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const [abierto, setAbierto] = useState<string | null>(null);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.focus();
    return () => anterior?.focus?.();
  }, []);

  const ultimo = presentacion.periodos.at(-1)!;
  const mesNuevo = mesSiguiente(ultimo);
  const destino: DestinoMes = mes === 'nuevo' ? { periodo: mesNuevo, nuevo: true } : { periodo: presentacion.periodos.includes(mes) ? mes : periodo, nuevo: false };

  const leer = async (archivo: File) => {
    setLeyendo(true);
    setError(null);
    try {
      const [{ leerArchivo, ArchivoNoLegible }, bytes] = await Promise.all([import('@/lib/excel/leer'), archivo.arrayBuffer()]);
      try {
        setLibro(leerArchivo(archivo.name, new Uint8Array(bytes)));
        setHojas({});
        setMarcados({});
      } catch (e) {
        setError(e instanceof ArchivoNoLegible ? e.message : 'No se pudo leer el archivo. Ábrelo en Excel, guárdalo como .xlsx y vuelve a intentarlo.');
      }
    } catch {
      setError('No se pudo abrir el archivo.');
    } finally {
      setLeyendo(false);
    }
  };

  // Hoja propuesta para cada dato (cambia solo con el archivo o el mes).
  const propuestas = useMemo(() => (libro ? asignarHojas(presentacion, libro, destino.periodo) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [libro, destino.periodo]);

  const planes = useMemo(() => {
    if (!libro) return [];
    const opciones = { destino, ajustar, combinar, hojas, propuestas };
    return Object.values(presentacion.datos)
      .map((c) => planConjunto(presentacion, libro, c, opciones))
      // Primero los que tienen hoja; luego por orden de diapositiva.
      .sort((a, b) => Number(!a.hoja) - Number(!b.hoja) || primeraDiapositiva(presentacion, a.conjunto.id) - primeraDiapositiva(presentacion, b.conjunto.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libro, presentacion, destino.periodo, destino.nuevo, ajustar, combinar, hojas, propuestas]);

  const elegido = (plan: PlanConjunto) => !plan.motivo && (marcados[plan.conjunto.id] ?? cambiaAlgo(plan));
  const elegidos = planes.filter(elegido);

  const resultado = useMemo(() => {
    if (!elegidos.length) return { ops: [] as Operacion[], motivo: null as string | null };
    const ops = opsDePlanes(presentacion, elegidos, destino);
    const { presentacion: previa } = aplicarVarias(presentacion, ops);
    const v = validarPresentacion(previa);
    return { ops, motivo: v.ok ? null : `No se puede cargar así: ${v.errores[0]}` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planes, marcados]);

  const cargar = () => {
    if (!resultado.ops.length || resultado.motivo) return;
    cambiar(resultado.ops);
    if (destino.periodo !== periodo) onPeriodo(destino.periodo);
    onCerrar();
  };

  const conHoja = planes.filter((x) => x.hoja);
  const sinHoja = planes.filter((x) => !x.hoja);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-tinta/45 p-4 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cargar-libro-titulo"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onCerrar();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setArrastrando(true);
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          const archivo = e.dataTransfer.files[0];
          if (archivo) void leer(archivo);
        }}
        className={`flex h-full max-h-[880px] w-full max-w-[1100px] flex-col rounded-2xl bg-white shadow-[0_24px_64px_-16px_rgba(36,26,32,0.45)] focus:outline-none ${arrastrando ? 'ring-4 ring-primario/40' : ''}`}
      >
        <header className="flex shrink-0 items-center gap-4 border-b border-linea px-6 py-4">
          <FileSpreadsheet size={22} className="shrink-0 text-primario" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id="cargar-libro-titulo" className="truncate text-xl font-bold tracking-tight text-tinta">Subir Excel con varios datos</h2>
            {libro && (
              <p className="mt-0.5 truncate text-sm text-tinta-suave">
                {libro.archivo} · {libro.hojas.length} {libro.hojas.length === 1 ? 'hoja' : 'hojas'}
                <button type="button" className="ml-2 font-semibold text-primario hover:underline" onClick={() => entrada.current?.click()}>Cambiar archivo</button>
              </p>
            )}
          </div>
          <BotonIcono etiqueta="Cerrar" onClick={onCerrar}><X size={20} /></BotonIcono>
        </header>

        <input
          ref={entrada}
          type="file"
          accept=".xlsx,.xlsm,.csv,.txt,.xls,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            e.target.value = '';
            if (archivo) void leer(archivo);
          }}
        />

        {!libro ? (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
            <div className="w-full max-w-xl space-y-4 rounded-2xl border-2 border-dashed border-linea-fuerte p-8 text-center">
              <FileSpreadsheet size={40} className="mx-auto text-tinta-suave" aria-hidden />
              <p className="text-lg font-semibold text-tinta">{leyendo ? 'Leyendo el archivo…' : 'Elige un Excel con varias hojas o arrástralo aquí'}</p>
              <p className="text-[14px] leading-snug text-tinta-suave">
                Por ejemplo, el que se descarga en Más → &quot;Excel de {nombrePeriodo(periodo)}&quot;, con los números del mes nuevo. También sirve otro libro: para cada gráfico o tabla se busca la hoja que más se le parece y tú revisas antes de cargar.
              </p>
              {error && <p role="alert" className="rounded-lg bg-[#FDECEC] p-3 text-[13px] text-[#8E1015]">{error}</p>}
              <button type="button" className={CLASE_BOTON_PRINCIPAL} onClick={() => entrada.current?.click()} disabled={leyendo}>
                <Upload size={16} aria-hidden /> Elegir archivo
              </button>
              <p className="text-[13px] leading-snug text-tinta-suave">El archivo se lee en este computador y no se sube a ninguna parte. Solo se guardan los datos que cargues.</p>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <aside aria-label="Configuración" className="w-[320px] shrink-0 space-y-6 overflow-y-auto border-r border-linea px-6 py-5">
              <section className="space-y-3">
                <Subtitulo>Mes</Subtitulo>
                <Opcion
                  etiqueta="Cargar los datos propios de cada mes en"
                  valor={mes === 'nuevo' ? 'nuevo' : destino.periodo}
                  opciones={[
                    ...[...presentacion.periodos].reverse().map((m) => ({ valor: m, nombre: nombrePeriodo(m) })),
                    ...(presentacion.periodos.length < TOPES.periodos ? [{ valor: 'nuevo', nombre: `Nuevo mes: ${nombrePeriodo(mesNuevo)}` }] : []),
                  ]}
                  onCambiar={(m) => setMes(m)}
                  nota={mes === 'nuevo' ? `Se agrega ${nombrePeriodo(mesNuevo)} copiando ${nombrePeriodo(ultimo)} y se cargan los datos encima.` : 'Los datos iguales en todos los meses se actualizan para todos.'}
                />
              </section>
              <section className="space-y-3">
                <Subtitulo>Ajustar al formato actual</Subtitulo>
                <Casilla
                  etiqueta="Ajustar al formato que ya tiene"
                  nota="Toma solo las filas del mes, quita repetidas y totales nuevos, y deja los números (% y millones) y las fechas como ya están."
                  marcada={ajustar}
                  onCambiar={setAjustar}
                />
                {ajustar && (
                  <Casilla
                    etiqueta="En las series de tiempo, agregar los meses nuevos"
                    nota="Las filas que ya estaban y no vienen en el archivo se quedan. Sin marcar, se reemplazan todas."
                    marcada={combinar}
                    onCambiar={setCombinar}
                  />
                )}
              </section>
              <p className="text-[13px] leading-snug text-tinta-suave">
                Se marcan solos los datos que cambian. Todo lo que cargues es un solo paso: Deshacer lo quita entero.
              </p>
            </aside>

            <main className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
              <p className="mb-3 text-[15px] text-tinta">
                Se encontró hoja para <strong>{conHoja.length}</strong> de {planes.length} datos.
              </p>
              <ul className="space-y-2">
                {conHoja.map((plan) => (
                  <FilaPlan
                    key={plan.conjunto.id}
                    plan={plan}
                    presentacion={presentacion}
                    libro={libro}
                    marcado={elegido(plan)}
                    abierto={abierto === plan.conjunto.id}
                    onAbrir={() => setAbierto((a) => (a === plan.conjunto.id ? null : plan.conjunto.id))}
                    onMarcar={(v) => setMarcados((m) => ({ ...m, [plan.conjunto.id]: v }))}
                    onHoja={(h) => setHojas((x) => ({ ...x, [plan.conjunto.id]: h }))}
                  />
                ))}
              </ul>
              {sinHoja.length > 0 && (
                <>
                  <h3 className="mb-2 mt-6 text-sm font-semibold text-tinta">Sin hoja en este archivo ({sinHoja.length})</h3>
                  <ul className="space-y-2">
                    {sinHoja.map((plan) => (
                      <FilaPlan
                        key={plan.conjunto.id}
                        plan={plan}
                        presentacion={presentacion}
                        libro={libro}
                        marcado={false}
                        abierto={false}
                        onAbrir={() => {}}
                        onMarcar={() => {}}
                        onHoja={(h) => setHojas((x) => ({ ...x, [plan.conjunto.id]: h }))}
                      />
                    ))}
                  </ul>
                </>
              )}
            </main>
          </div>
        )}

        <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-linea px-6 py-3">
          <p className="min-w-0 flex-1 text-[14px] leading-snug text-tinta-suave" role={resultado.motivo ? 'alert' : 'status'}>
            {libro && (resultado.motivo ? <strong className="text-[#8E1015]">{resultado.motivo}</strong> : elegidos.length ? (
              <>Se actualizarán <strong className="text-tinta">{elegidos.length} {elegidos.length === 1 ? 'dato' : 'datos'}</strong>{elegidos.some((x) => x.conjunto.porPeriodo) && <> en <strong className="text-tinta">{nombrePeriodo(destino.periodo)}</strong></>}.</>
            ) : 'Marca los datos que quieres cargar.')}
          </p>
          <button type="button" className={CLASE_BOTON} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={CLASE_BOTON_PRINCIPAL} onClick={cargar} disabled={!resultado.ops.length || Boolean(resultado.motivo)}>
            <Upload size={16} aria-hidden /> Cargar
          </button>
        </footer>
      </div>
    </div>
  );
}

function primeraDiapositiva(p: Presentacion, conjunto: string): number {
  const usa = new Set(bloquesQueUsan(p, conjunto));
  const i = p.diapositivas.findIndex((d) => d.bloques.some((b) => usa.has(b.id)));
  return i < 0 ? 999 : i;
}

function FilaPlan({ plan, presentacion, libro, marcado, abierto, onAbrir, onMarcar, onHoja }: {
  plan: PlanConjunto;
  presentacion: Presentacion;
  libro: Libro;
  marcado: boolean;
  abierto: boolean;
  onAbrir: () => void;
  onMarcar: (v: boolean) => void;
  onHoja: (hoja: string | null) => void;
}) {
  const { conjunto, cambios } = plan;
  const n = primeraDiapositiva(presentacion, conjunto.id);
  const cambia = cambiaAlgo(plan);
  const resumen = plan.motivo
    ? plan.motivo
    : !cambia
      ? 'Sin cambios'
      : [
        cambios.celdas ? `${cambios.celdas} ${cambios.celdas === 1 ? 'celda cambia' : 'celdas cambian'}` : '',
        cambios.agregadas ? `+${cambios.agregadas} ${cambios.agregadas === 1 ? 'fila' : 'filas'}` : '',
        cambios.quitadas ? `−${cambios.quitadas} ${cambios.quitadas === 1 ? 'fila' : 'filas'}` : '',
      ].filter(Boolean).join(' · ');
  const muchas = plan.antes.length > 0 && (plan.filas.length >= plan.antes.length * 1.5 || plan.filas.length <= plan.antes.length * 0.5);
  return (
    <li className={`rounded-xl border ${marcado ? 'border-primario/50 bg-tinte/40' : 'border-linea'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <input
          type="checkbox"
          aria-label={`Cargar ${conjunto.nombre}`}
          checked={marcado}
          disabled={Boolean(plan.motivo)}
          onChange={(e) => onMarcar(e.target.checked)}
          className="h-4 w-4 shrink-0 accent-primario disabled:opacity-40"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-tinta">{conjunto.nombre}</p>
          <p className="text-[13px] text-tinta-suave">
            {n < 999 ? `Diapositiva ${n + 1} · ` : ''}{conjunto.porPeriodo ? 'propio de cada mes' : 'igual en todos los meses'}
            {plan.hoja && !plan.motivo && <> · {plan.antes.length} → <strong className={muchas ? 'text-[#9A5B00]' : 'text-tinta'}>{plan.filas.length} filas</strong></>}
          </p>
        </div>
        <select
          aria-label={`Hoja de ${conjunto.nombre}`}
          value={plan.hoja ?? NO_CARGAR}
          onChange={(e) => onHoja(e.target.value === NO_CARGAR ? null : e.target.value)}
          className="h-9 max-w-56 rounded-lg border border-linea-fuerte bg-white px-2 text-[14px] text-tinta"
        >
          <option value={NO_CARGAR}>— No cargar —</option>
          {libro.hojas.filter((h) => h.celdas.length).map((h) => <option key={h.nombre} value={h.nombre}>{h.nombre}</option>)}
        </select>
        <span className={`w-44 shrink-0 text-right text-[13px] ${plan.motivo ? 'text-tinta-suave' : cambia ? 'font-semibold text-tinta' : 'text-tinta-suave'}`}>{resumen}</span>
        {plan.hoja && (
          <button type="button" onClick={onAbrir} aria-expanded={abierto} className="flex h-8 items-center gap-1 rounded-full px-2 text-[13px] text-tinta-suave hover:bg-fondo-app hover:text-tinta">
            Detalles <ChevronDown size={14} className={abierto ? 'rotate-180' : ''} aria-hidden />
          </button>
        )}
      </div>
      {abierto && plan.hoja && (
        <div className="space-y-3 border-t border-linea px-4 py-3 text-[13px] leading-snug">
          <div>
            <p className="mb-1 font-semibold text-tinta">De dónde sale cada columna (hoja {plan.hoja}, encabezados en la fila {plan.encabezados})</p>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-0.5">
              {conjunto.columnas.map((c) => (
                <li key={c.clave} className="flex gap-1.5">
                  <span className="truncate text-tinta">{c.nombre}</span>
                  <span className="text-tinta-suave">←</span>
                  {plan.desde[c.clave] ? (
                    <span className={`truncate ${plan.emparejadas[c.clave]?.como === 'posicion' ? 'font-semibold text-[#9A5B00]' : 'text-tinta-suave'}`}>
                      {plan.desde[c.clave]}{plan.emparejadas[c.clave]?.como === 'posicion' ? ' (por posición)' : ''}
                    </span>
                  ) : <span className="font-semibold text-[#8E1015]">no está: queda vacía</span>}
                </li>
              ))}
            </ul>
          </div>
          {plan.notas.length > 0 && (
            <ul className="space-y-1">
              {plan.notas.map((n) => (
                <li key={n} className="flex gap-2 text-tinta">
                  {/no se encontr|no se entendi/i.test(n) ? <TriangleAlert size={14} className="mt-0.5 shrink-0 text-[#9A5B00]" aria-hidden /> : <Check size={14} className="mt-0.5 shrink-0 text-[#0B7A4B]" aria-hidden />}
                  {n}
                </li>
              ))}
            </ul>
          )}
          <p className="text-tinta-suave">Para ajustar columnas o filas a mano, cierra esta ventana y usa &quot;Cargar Excel&quot; en la tarjeta del gráfico.</p>
        </div>
      )}
    </li>
  );
}
