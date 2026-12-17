'use client';

// Controles del panel agregados el 2026-12-16: la zona del título de la
// diapositiva (línea, colores, alto y espacio), el borde y los cuadros de un
// bloque, y las figuras. Ver "Estilo de bloques y figuras" y "Zona del
// título" en PLAN.md.

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Circle, Minus, MoveRight, Square, type LucideIcon } from 'lucide-react';
import { ALTO_TITULO_MAX, ALTO_TITULO_MIN, altoEncabezado, modoZona, type ModoZona } from '@/lib/encabezado';
import { opsEncabezado } from '@/lib/edicion/plantillas';
import { configFiguraDe, type ConfigFigura, type Operacion } from '@/lib/edicion/operaciones';
import type { Bloque, BloqueFigura, CuadrosBloque, Diapositiva, Encabezado, EstiloBloque, FormaFigura, Presentacion } from '@/lib/tipos';
import { ElegirColor, FONDOS_SUGERIDOS, LETRAS_SUGERIDAS } from './Colores';
import { CLASE_BOTON, Campo, Casilla, Deslizador } from './piezas';

type Cambiar = (ops: Operacion | Operacion[], grupo?: string) => void;
/** Un cambio parcial: null o undefined quitan el campo. */
type Cambio<T> = { [K in keyof T]?: T[K] | null };

const COLORES_LINEA: { nombre: string; color: string }[] = [
  { nombre: 'Sin línea', color: 'ninguna' },
  { nombre: 'Magenta', color: '#D4145A' },
  { nombre: 'Naranja', color: '#E36A0B' },
  { nombre: 'Azul', color: '#2274C4' },
  { nombre: 'Verde', color: '#0B9B7A' },
  { nombre: 'Morado', color: '#8250D6' },
  { nombre: 'Tinta', color: '#241A20' },
  { nombre: 'Gris', color: '#9B8F96' },
];

/** Bordes sugeridos: los colores de la marca y grises. */
const BORDES_SUGERIDOS: { nombre: string; color: string }[] = [
  { nombre: 'Magenta', color: '#D4145A' },
  { nombre: 'Rosado', color: '#F4A9C3' },
  { nombre: 'Naranja', color: '#E36A0B' },
  { nombre: 'Azul', color: '#2274C4' },
  { nombre: 'Verde', color: '#0B9B7A' },
  { nombre: 'Morado', color: '#8250D6' },
  { nombre: 'Gris claro', color: '#D9D1D5' },
  { nombre: 'Tinta', color: '#241A20' },
];

// ---------------------------------------------------------------------------
// Espacio de la hoja (2026-12-17): normal, título abierto u hoja libre

const MODOS: { valor: ModoZona; nombre: string; detalle: string }[] = [
  { valor: 'cerrada', nombre: 'Normal', detalle: 'El título arriba y los bloques debajo.' },
  { valor: 'abierta', nombre: 'Título abierto', detalle: 'Los bloques también pueden ir junto al título (un logo, una cifra...).' },
  { valor: 'hoja', nombre: 'Hoja libre', detalle: 'Todo se mueve a cualquier lugar de la hoja, de borde a borde, también el título.' },
];

/** Las operaciones para pasar la diapositiva a ese modo (sin que nada salte de lugar). */
export function opsModo(presentacion: Presentacion, diapositiva: Diapositiva, modo: ModoZona): Operacion[] {
  return opsEncabezado(presentacion, diapositiva, { libre: modo === 'abierta' || undefined, hoja: modo === 'hoja' || undefined });
}

export function EditorEspacio({ presentacion, diapositiva, cambiar }: { presentacion: Presentacion; diapositiva: Diapositiva; cambiar: Cambiar }) {
  const modo = modoZona(diapositiva);
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold text-tinta">Espacio de la hoja</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {MODOS.map((m) => (
          <label
            key={m.valor}
            title={m.detalle}
            className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center text-[13px] leading-tight has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primario ${modo === m.valor ? 'border-primario bg-tinte font-semibold text-tinta' : 'border-linea-fuerte text-tinta-suave hover:bg-fondo-app'}`}
          >
            <input type="radio" name={`espacio-${diapositiva.id}`} className="sr-only" checked={modo === m.valor} onChange={() => cambiar(opsModo(presentacion, diapositiva, m.valor))} />
            <MiniaturaModo modo={m.valor} />
            {m.nombre}
          </label>
        ))}
      </div>
      <p className="mt-1 text-[13px] leading-snug text-tinta-suave">
        {MODOS.find((m) => m.valor === modo)!.detalle} Al cambiar, nada se mueve de lugar{modo === 'hoja' ? '; arrastra el título o estíralo como a un bloque.' : '.'}
      </p>
    </fieldset>
  );
}

/** Dibujito de cada modo: dónde va el título (oscuro) y dónde pueden ir los bloques (rosado). */
function MiniaturaModo({ modo }: { modo: ModoZona }) {
  return (
    <svg viewBox="0 0 48 27" className="h-[27px] w-[48px]" aria-hidden>
      <rect x="0.5" y="0.5" width="47" height="26" rx="2" fill="#fff" stroke="#D9D1D5" />
      {modo === 'hoja'
        ? <rect x="1.5" y="1.5" width="45" height="24" rx="1.5" fill="#FCE8EF" />
        : <rect x="4" y={modo === 'abierta' ? 3 : 9} width="40" height={modo === 'abierta' ? 19 : 13} rx="1.5" fill="#FCE8EF" />}
      <rect x={modo === 'hoja' ? 14 : 4} y={modo === 'hoja' ? 11 : 3.5} width="18" height="3" rx="1" fill="#241A20" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Zona del título

export function EditorEncabezado({ presentacion, diapositiva, cambiar }: { presentacion: Presentacion; diapositiva: Diapositiva; cambiar: Cambiar }) {
  const enc = diapositiva.encabezado ?? {};
  const poner = (cambio: Partial<Encabezado>, grupo?: string) => cambiar(opsEncabezado(presentacion, diapositiva, cambio), grupo);
  const modo = modoZona(diapositiva);
  const otras = presentacion.diapositivas.filter((d) => d.tipo === 'contenido' && d.id !== diapositiva.id);
  const aTodas = () => cambiar(otras.map((d): Operacion => {
    // A cada una lo de esta, sin tocar cómo usa su espacio (ni dónde está su título).
    const { libre: _l, hoja: _h, ubicacion: _u, ...deEsta } = enc;
    const { linea: _a, colorTitulo: _b, colorSubtitulo: _c, alto: _d, ...suyo } = d.encabezado ?? {};
    const valor: Encabezado = { ...deEsta, ...suyo };
    return { op: 'diapositiva.encabezado', diapositiva: d.id, valor: Object.keys(valor).length ? valor : null };
  }));

  return (
    <details className="group rounded-lg border border-linea-fuerte p-3" open={Boolean(diapositiva.encabezado)}>
      <summary className="cursor-pointer text-sm font-semibold text-tinta">Zona del título (línea, colores y alto)</summary>
      <div className="mt-3 space-y-3">
        <ElegirColor
          etiqueta="Línea junto al título"
          valor={enc.linea ?? null}
          opciones={COLORES_LINEA}
          ninguno="Degradado"
          onCambiar={(linea) => poner({ linea: linea ?? undefined })}
        />
        <ElegirColor etiqueta="Color del título" valor={enc.colorTitulo ?? null} opciones={LETRAS_SUGERIDAS} ninguno="El de siempre" onCambiar={(c) => poner({ colorTitulo: c ?? undefined })} />
        {diapositiva.subtitulo && (
          <ElegirColor etiqueta="Color del subtítulo" valor={enc.colorSubtitulo ?? null} opciones={LETRAS_SUGERIDAS} ninguno="El de siempre" onCambiar={(c) => poner({ colorSubtitulo: c ?? undefined })} />
        )}
        {modo !== 'hoja' && (
          <Deslizador
            etiqueta="Alto de la zona del título"
            valor={enc.alto ?? null}
            porDefecto={altoEncabezado({ ...diapositiva, encabezado: { ...enc, alto: undefined } }, presentacion)}
            minimo={ALTO_TITULO_MIN}
            maximo={ALTO_TITULO_MAX}
            paso={2}
            onCambiar={(alto) => poner({ alto: alto ?? undefined }, `alto-titulo-${diapositiva.id}`)}
            nota="Es el mismo en todas las diapositivas (con o sin subtítulo), así los bloques empiezan a la misma altura. Si el título no cabe, la zona crece."
          />
        )}
        {otras.length > 0 && (
          <button type="button" className={CLASE_BOTON} onClick={aTodas} title="La línea, los colores y el alto de esta diapositiva, en todas las de contenido">
            Usar en todas las diapositivas
          </button>
        )}
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Borde, esquinas, color del título y cuadros de un bloque

export function ponerEstilo(bloque: Bloque, cambio: Partial<EstiloBloque>): Operacion {
  const estilo: EstiloBloque = { ...bloque.estilo };
  for (const [k, v] of Object.entries(cambio) as [keyof EstiloBloque, unknown][]) {
    if (v === undefined || v === null) delete estilo[k];
    else (estilo as Record<string, unknown>)[k] = v;
  }
  return { op: 'bloque.estilo', bloque: bloque.id, valor: Object.keys(estilo).length ? estilo : null };
}

export function EditorBorde({ bloque, cambiar }: { bloque: Bloque; cambiar: Cambiar }) {
  const estilo = bloque.estilo ?? {};
  const poner = (cambio: Partial<EstiloBloque>, grupo?: string) => cambiar(ponerEstilo(bloque, cambio), grupo);
  const conCuadros = bloque.tipo === 'cifras' || bloque.tipo === 'tarjetas';
  const cuadros = estilo.cuadros;
  const ponerCuadros = (cambio: Cambio<CuadrosBloque> | null, grupo?: string) => {
    if (cambio === null) return poner({ cuadros: undefined });
    const nuevo: CuadrosBloque = { ...cuadros };
    for (const [k, v] of Object.entries(cambio) as [keyof CuadrosBloque, unknown][]) {
      if (v === undefined || v === null) delete nuevo[k];
      else (nuevo as Record<string, unknown>)[k] = v;
    }
    poner({ cuadros: nuevo }, grupo);
  };
  const hayFondo = Boolean(bloque.fondo || bloque.colorFondo || estilo.borde);

  return (
    <div className="space-y-3">
      <ElegirColor
        etiqueta="Borde de color"
        valor={estilo.borde ?? null}
        opciones={BORDES_SUGERIDOS}
        ninguno="Sin borde"
        onCambiar={(borde) => poner({ borde: borde ?? undefined })}
      />
      {estilo.borde && (
        <Deslizador etiqueta="Grosor del borde" valor={estilo.grosor ?? null} porDefecto={2} minimo={1} maximo={8} onCambiar={(grosor) => poner({ grosor: grosor ?? undefined }, `grosor-${bloque.id}`)} />
      )}
      {hayFondo && (
        <Deslizador
          etiqueta="Esquinas redondeadas"
          valor={estilo.radio ?? null}
          porDefecto={14}
          minimo={0}
          maximo={60}
          onCambiar={(radio) => poner({ radio: radio ?? undefined }, `radio-${bloque.id}`)}
          nota="0 es en punta; más, más redondas."
        />
      )}
      {conCuadros && (
        <div className="space-y-3 rounded-lg bg-fondo-app p-3">
          <Casilla
            etiqueta={bloque.tipo === 'cifras' ? 'Cada cifra en su propio cuadro' : 'Colores propios para los cuadros'}
            marcada={Boolean(cuadros)}
            onCambiar={(si) => ponerCuadros(si ? { fondo: '#FCE8EF', borde: '#F4A9C3' } : null)}
          />
          {cuadros && (
            <>
              <ElegirColor etiqueta="Fondo de los cuadros" valor={cuadros.fondo ?? null} opciones={FONDOS_SUGERIDOS} ninguno="Blanco" onCambiar={(fondo) => ponerCuadros({ fondo })} />
              <ElegirColor etiqueta="Borde de los cuadros" valor={cuadros.borde ?? null} opciones={BORDES_SUGERIDOS} ninguno="Gris claro" onCambiar={(borde) => ponerCuadros({ borde })} />
              <Deslizador etiqueta="Esquinas de los cuadros" valor={cuadros.radio ?? null} porDefecto={12} minimo={0} maximo={60} onCambiar={(radio) => ponerCuadros({ radio }, `radio-cuadros-${bloque.id}`)} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Figuras

const FORMAS: { valor: FormaFigura; nombre: string; Icono: LucideIcon }[] = [
  { valor: 'rectangulo', nombre: 'Cuadro', Icono: Square },
  { valor: 'elipse', nombre: 'Círculo', Icono: Circle },
  { valor: 'linea', nombre: 'Línea', Icono: Minus },
  { valor: 'lineaVertical', nombre: 'Línea vertical', Icono: Minus },
  { valor: 'flecha', nombre: 'Flecha', Icono: MoveRight },
];

const DIRECCIONES: { valor: NonNullable<BloqueFigura['direccion']>; nombre: string; Icono: LucideIcon }[] = [
  { valor: 'derecha', nombre: 'Derecha', Icono: ArrowRight },
  { valor: 'izquierda', nombre: 'Izquierda', Icono: ArrowLeft },
  { valor: 'abajo', nombre: 'Abajo', Icono: ArrowDown },
  { valor: 'arriba', nombre: 'Arriba', Icono: ArrowUp },
];

export function EditorFigura({ bloque, cambiar }: { bloque: BloqueFigura; cambiar: Cambiar }) {
  const config = configFiguraDe(bloque);
  const poner = (cambio: Cambio<ConfigFigura>, grupo?: string) => {
    const nuevo: ConfigFigura = { ...config };
    for (const [k, v] of Object.entries(cambio) as [keyof ConfigFigura, unknown][]) {
      if (v === undefined || v === null || v === '') delete nuevo[k];
      else (nuevo as Record<string, unknown>)[k] = v;
    }
    cambiar({ op: 'figura.config', bloque: bloque.id, valor: nuevo }, grupo);
  };
  const conRelleno = bloque.forma === 'rectangulo' || bloque.forma === 'elipse';
  // De cuadro a línea (o al revés) el color de relleno no sirve: vuelve al de siempre.
  const cambiarForma = (forma: FormaFigura) => {
    const rellena = forma === 'rectangulo' || forma === 'elipse';
    if (rellena === conRelleno) return poner({ forma });
    poner(rellena ? { forma, color: '#FCE8EF', grosor: null, direccion: null } : { forma, color: null, borde: null, texto: null, radio: null, grosor: null });
  };
  const boton = (activo: boolean) => `flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[12px] leading-tight ${activo ? 'border-primario bg-tinte font-semibold text-tinta' : 'border-linea-fuerte text-tinta-suave hover:bg-fondo-app'}`;

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-sm font-semibold text-tinta">Forma</p>
        <div role="radiogroup" aria-label="Forma" className="grid grid-cols-5 gap-1.5">
          {FORMAS.map(({ valor, nombre, Icono }) => (
            <button key={valor} type="button" role="radio" aria-checked={bloque.forma === valor} className={boton(bloque.forma === valor)} onClick={() => cambiarForma(valor)}>
              <Icono size={18} aria-hidden className={valor === 'lineaVertical' ? 'rotate-90' : ''} />
              {nombre}
            </button>
          ))}
        </div>
      </div>
      {bloque.forma === 'flecha' && (
        <div>
          <p className="mb-1 text-sm font-semibold text-tinta">Hacia dónde apunta</p>
          <div role="radiogroup" aria-label="Hacia dónde apunta" className="grid grid-cols-4 gap-1.5">
            {DIRECCIONES.map(({ valor, nombre, Icono }) => {
              const activo = (bloque.direccion ?? 'derecha') === valor;
              return (
                <button key={valor} type="button" role="radio" aria-checked={activo} className={boton(activo)} onClick={() => poner({ direccion: valor === 'derecha' ? undefined : valor })}>
                  <Icono size={18} aria-hidden /> {nombre}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <ElegirColor
        etiqueta={conRelleno ? 'Relleno' : 'Color'}
        valor={bloque.color ?? null}
        opciones={conRelleno ? FONDOS_SUGERIDOS : BORDES_SUGERIDOS}
        ninguno={conRelleno ? 'Sin relleno' : 'Magenta'}
        onCambiar={(color) => poner({ color })}
      />
      {conRelleno && (
        <ElegirColor etiqueta="Borde" valor={bloque.borde ?? null} opciones={BORDES_SUGERIDOS} ninguno="Sin borde" onCambiar={(borde) => poner({ borde })} />
      )}
      {(!conRelleno || bloque.borde) && (
        <Deslizador
          etiqueta={conRelleno ? 'Grosor del borde' : 'Grosor'}
          valor={bloque.grosor ?? null}
          porDefecto={bloque.forma === 'flecha' ? 4 : 2}
          minimo={1}
          maximo={24}
          onCambiar={(grosor) => poner({ grosor }, `grosor-figura-${bloque.id}`)}
        />
      )}
      {bloque.forma === 'rectangulo' && (
        <Deslizador etiqueta="Esquinas redondeadas" valor={bloque.radio ?? null} porDefecto={0} minimo={0} maximo={120} onCambiar={(radio) => poner({ radio }, `radio-figura-${bloque.id}`)} />
      )}
      {conRelleno && (
        <Campo
          etiqueta="Texto adentro"
          valor={bloque.texto ?? ''}
          marcador="Opcional (igual en todos los meses)"
          maximo={200}
          onCambiar={(texto) => poner({ texto }, `texto-figura-${bloque.id}`)}
        />
      )}
      <p className="text-[13px] leading-snug text-tinta-suave">
        Para poner la figura detrás de otros bloques (por ejemplo, un cuadro de color detrás de unas cifras), elígela en la diapositiva y toca &quot;Enviar al fondo&quot;.
      </p>
    </div>
  );
}
