'use client';

import dynamic from 'next/dynamic';
import { Fragment, useContext, useLayoutEffect, useState } from 'react';
import { conjuntoDe, filasDe, resolverCifra, valorDe } from '@/lib/datos';
import { formatear } from '@/lib/formato';
import { trozos } from '@/lib/formatoTexto';
import { contraste } from '@/lib/color';
import { fuenteCss } from '@/lib/fuentes';
import { Editando, EscalaLetra, FuenteActual } from './graficoComun';
import { ruta as rutaImagen } from '@/lib/imagenes';
import { conMes } from '@/lib/periodos';
import { armarTabla, type ColumnaVista, type TablaArmada } from '@/lib/tablas';
import type {
  Bloque, BloqueFigura, BloqueImagen, BloqueCifras, BloqueGrafico, BloqueTabla, BloqueTarjetas, BloqueTexto, CuadrosBloque, Fila, IdPeriodo, Presentacion, Resaltado,
} from '@/lib/tipos';
import { SinDatos } from './SinDatos';

// La librería de gráficos solo se descarga cuando una diapositiva la necesita.
const Grafico = dynamic(() => import('./Grafico'), {
  ssr: false,
  loading: () => <div className="h-full rounded-[10px] bg-fondo-app" aria-label="Cargando gráfico" />,
});

interface Contexto {
  presentacion: Presentacion;
  periodo: IdPeriodo;
}

/** Colores de los valores con signo: legibles sobre blanco. */
export const POSITIVO = '#0F7B55';
export const NEGATIVO = '#B42318';

/**
 * Mide el alto y el ancho de una caja (en px del lienzo). Devuelve una ref de
 * función: sigue midiendo aunque la caja aparezca después (por ejemplo, al
 * pasar de un mes sin datos a uno con datos).
 */
function useMedida<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  useLayoutEffect(() => {
    if (!el) return;
    const medir = () => setMedida({ ancho: el.clientWidth, alto: el.clientHeight });
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [el]);
  return [setEl, medida] as const;
}

/**
 * Tamaño de letra (en px del lienzo) para que el contenido quepa en su caja
 * sin desplazamiento: prueba tamaños entre `base` y el 40 % de `base` y deja
 * el mayor que cabe. Vuelve a calcular si cambian el contenido o la caja. La
 * base se multiplica por el tamaño de letra elegido (EscalaLetra).
 */
/** Hasta dónde se achica la letra para caber (2026-11-19: antes 60 %, para cuadros chicos). */
const MINIMO_AJUSTE = 0.4;

function useAjuste<T extends HTMLElement>(clave: string, baseSinEscala: number) {
  const escala = useContext(EscalaLetra);
  const base = baseSinEscala * escala;
  const [el, setEl] = useState<T | null>(null);
  const [tamano, setTamano] = useState(base);
  // Otro tipo de letra ocupa otro espacio: se vuelve a calcular al cambiarlo.
  const fuente = useContext(FuenteActual);
  useLayoutEffect(() => {
    if (!el) return;
    const cabe = () => el.scrollHeight <= el.clientHeight + 1;
    const ajustar = () => {
      el.style.fontSize = `${base}px`;
      if (cabe()) return setTamano(base);
      let bajo = base * MINIMO_AJUSTE;
      let alto = base;
      for (let i = 0; i < 7; i++) {
        const medio = (bajo + alto) / 2;
        el.style.fontSize = `${medio}px`;
        if (cabe()) bajo = medio;
        else alto = medio;
      }
      el.style.fontSize = `${bajo}px`;
      setTamano(Math.floor(bajo * 10) / 10);
    };
    ajustar();
    let ancho = el.offsetWidth;
    let altoCaja = el.offsetHeight;
    const observador = new ResizeObserver(() => {
      if (el.offsetWidth === ancho && el.offsetHeight === altoCaja) return;
      ancho = el.offsetWidth;
      altoCaja = el.offsetHeight;
      ajustar();
    });
    observador.observe(el);
    // Y cuando termina de cargar la letra (al principio se mide con otra).
    let vivo = true;
    const alCargar = () => vivo && ajustar();
    document.fonts?.ready.then(alCargar);
    document.fonts?.addEventListener('loadingdone', alCargar);
    return () => {
      vivo = false;
      observador.disconnect();
      document.fonts?.removeEventListener('loadingdone', alCargar);
    };
  }, [el, clave, base, fuente]);
  return [setEl, tamano, tamano <= base * MINIMO_AJUSTE + 0.1] as const;
}

export function VistaBloque({ bloque, ...contexto }: Contexto & { bloque: Bloque }) {
  const escalaDiapositiva = useContext(EscalaLetra);
  const escala = escalaDiapositiva * (bloque.letra ?? 100) / 100;
  // data-vp-bloque: lo usa el editor para dibujar el marco que mueve el bloque.
  let interior = <VistaBloqueInterior bloque={bloque} {...contexto} />;
  const estilo: React.CSSProperties & Record<string, string | number> = {};
  if (bloque.fuente) {
    const css = fuenteCss(bloque.fuente);
    estilo.fontFamily = css;
    interior = <FuenteActual.Provider value={css}>{interior}</FuenteActual.Provider>;
  }
  if (escala !== escalaDiapositiva) {
    estilo['--vp-letra'] = escala;
    interior = <EscalaLetra.Provider value={escala}>{interior}</EscalaLetra.Provider>;
  }
  return <div data-vp-bloque={bloque.id} className="h-full min-h-0 min-w-0" style={estilo}>{interior}</div>;
}

/** Imagen subida; mientras no hay, al editar, un recuadro para subirla. */
function VistaImagen({ bloque }: { bloque: BloqueImagen }) {
  const editando = useContext(Editando);
  if (!bloque.imagen) {
    if (!editando) return null;
    return (
      <div className="@container flex h-full min-h-0 flex-col items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-linea-fuerte px-[12px] text-center">
        <p className="hidden text-[18px] font-semibold text-tinta @[140px]:block">Sin imagen</p>
        <p className="mt-[4px] hidden text-[14px] text-tinta-suave @[220px]:block">Súbela en el panel de la derecha.</p>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={rutaImagen(bloque.imagen)}
      alt={bloque.alt ?? ''}
      draggable={false}
      className={`block h-full min-h-0 w-full ${bloque.ajuste === 'cubrir' ? 'rounded-[10px] object-cover' : 'object-contain'}`}
    />
  );
}

/**
 * Figura de adorno (2026-12-16): rectángulo o elipse de color (con texto al
 * centro, si tiene), línea o flecha. Ocupa todo su lugar.
 */
function VistaFigura({ bloque, periodo }: { bloque: BloqueFigura; periodo: IdPeriodo }) {
  const { forma, color, borde, texto } = bloque;
  if (forma === 'linea' || forma === 'lineaVertical' || forma === 'flecha') {
    const tinta = color ?? 'var(--vp-primario)';
    const grosor = bloque.grosor ?? (forma === 'flecha' ? 4 : 2);
    if (forma !== 'flecha') {
      const vertical = forma === 'lineaVertical';
      return (
        <div className={`flex h-full w-full ${vertical ? 'justify-center' : 'items-center'}`}>
          <div style={{ background: tinta, borderRadius: grosor, ...(vertical ? { width: grosor, height: '100%' } : { height: grosor, width: '100%' }) }} />
        </div>
      );
    }
    // Flecha: la línea y la punta (un triángulo), girada según la dirección.
    const direccion = bloque.direccion ?? 'derecha';
    const vertical = direccion === 'arriba' || direccion === 'abajo';
    const punta = grosor * 3 + 6;
    const lado = `${punta * 0.6}px solid transparent`;
    const triangulo: React.CSSProperties = {
      derecha: { borderTop: lado, borderBottom: lado, borderLeft: `${punta}px solid ${tinta}` },
      izquierda: { borderTop: lado, borderBottom: lado, borderRight: `${punta}px solid ${tinta}` },
      abajo: { borderLeft: lado, borderRight: lado, borderTop: `${punta}px solid ${tinta}` },
      arriba: { borderLeft: lado, borderRight: lado, borderBottom: `${punta}px solid ${tinta}` },
    }[direccion];
    const linea = <div style={{ flex: 1, background: tinta, ...(vertical ? { width: grosor } : { height: grosor }) }} />;
    const cabeza = <div style={{ width: 0, height: 0, flexShrink: 0, ...triangulo }} />;
    const alReves = direccion === 'izquierda' || direccion === 'arriba';
    return (
      <div className={`flex h-full w-full items-center justify-center ${vertical ? 'flex-col' : ''}`}>
        {alReves ? cabeza : linea}
        {alReves ? linea : cabeza}
      </div>
    );
  }
  const oscuro = color ? esOscuro(color) : false;
  return (
    <div
      className="flex h-full w-full items-center justify-center overflow-hidden px-[16px] text-center"
      style={{
        background: color ?? 'transparent',
        border: borde ? `${bloque.grosor ?? 2}px solid ${borde}` : undefined,
        borderRadius: forma === 'elipse' ? '50%' : bloque.radio ?? 0,
        color: bloque.colorTexto ?? (oscuro ? '#FFFFFF' : 'var(--vp-texto, #241A20)'),
      }}
    >
      {texto && (
        <p className="text-[length:calc(22px*var(--vp-letra,1))] font-semibold leading-[1.25]">
          <ConNegritas texto={conMes(texto, periodo)} />
        </p>
      )}
    </div>
  );
}

/** Estilo de cada cuadro de cifras o tarjetas con "cada una en su cuadro". */
function estiloCuadro(c: CuadrosBloque): React.CSSProperties {
  return {
    background: c.fondo ?? '#FFFFFF',
    border: `1.5px solid ${c.borde ?? 'var(--color-linea)'}`,
    borderRadius: c.radio ?? 12,
    ...(c.fondo && esOscuro(c.fondo) ? { '--vp-texto': '#FFFFFF' } : {}),
  } as React.CSSProperties;
}

/** true si el bloque no tiene nada que mostrar en ese mes. */
export function vacioEnMes(bloque: Bloque, presentacion: Presentacion, periodo: IdPeriodo): boolean {
  switch (bloque.tipo) {
    case 'texto': return !valorDe(bloque.contenido, periodo)?.trim();
    case 'cifras': return !valorDe(bloque.cifras, periodo)?.length;
    case 'tarjetas': return !valorDe(bloque.tarjetas, periodo)?.length;
    case 'imagen': return !bloque.imagen;
    case 'figura': return false;
    default: {
      const conjunto = conjuntoDe(presentacion, bloque.datos);
      return !conjunto || !filasDe(conjunto, periodo)?.length;
    }
  }
}

function VistaBloqueInterior({ bloque, ...contexto }: Contexto & { bloque: Bloque }) {
  const editando = useContext(Editando);
  // Fuera de la edición, un bloque sin nada en este mes no se ve (ni su
  // título, ni su nota, ni su fondo).
  if (!editando && vacioEnMes(bloque, contexto.presentacion, contexto.periodo)) return null;
  // La figura es su propio dibujo: sin título, nota ni fondo de bloque.
  if (bloque.tipo === 'figura') return <VistaFigura bloque={bloque} periodo={contexto.periodo} />;
  const contenido = (() => {
    switch (bloque.tipo) {
      case 'grafico': return <VistaGrafico bloque={bloque} {...contexto} />;
      case 'tabla': return <VistaTabla bloque={bloque} {...contexto} />;
      case 'texto': return <VistaTexto bloque={bloque} {...contexto} />;
      case 'cifras': return <VistaCifras bloque={bloque} {...contexto} />;
      case 'tarjetas': return <VistaTarjetas bloque={bloque} {...contexto} />;
      case 'imagen': return <VistaImagen bloque={bloque} />;
    }
  })();
  const conMarco = !bloque.titulo && !bloque.nota ? contenido : (
    <div className="flex h-full min-h-0 flex-col">
      {bloque.titulo && (
        <h3
          className="mb-[12px] shrink-0 text-[length:calc(16px*var(--vp-letra,1))] font-bold uppercase tracking-[0.06em] text-primario"
          style={bloque.estilo?.colorTitulo ? { color: bloque.estilo.colorTitulo } : undefined}
        >
          {conMes(bloque.titulo, contexto.periodo)}
        </h3>
      )}
      <div className="min-h-0 flex-1">{contenido}</div>
      {bloque.nota && <p className="mt-[8px] shrink-0 text-[length:calc(13px*var(--vp-letra,1))] leading-[1.4] text-tinta-suave"><ConNegritas texto={conMes(bloque.nota, contexto.periodo)} /></p>}
    </div>
  );
  const { colorFondo } = bloque;
  const borde = bloque.estilo?.borde;
  // Sobre un color oscuro, si no se eligió color de letra, va en blanco.
  const colorTexto = bloque.colorTexto ?? (colorFondo && esOscuro(colorFondo) ? '#FFFFFF' : undefined);
  if (!bloque.fondo && !colorFondo && !colorTexto && !borde) return conMarco;
  const relleno = colorFondo || bloque.fondo || borde ? 'px-[22px] py-[12px]' : '';
  const clase = colorFondo ? '' : bloque.fondo ? CLASE_FONDO[bloque.fondo] : '';
  const estilo = {
    ...(relleno ? { borderRadius: bloque.estilo?.radio ?? 14 } : {}),
    ...(colorFondo ? { background: colorFondo } : {}),
    ...(borde ? { border: `${bloque.estilo?.grosor ?? 2}px solid ${borde}` } : {}),
    ...(colorTexto ? { '--vp-texto': colorTexto } : {}),
  } as React.CSSProperties;
  return <div className={`h-full min-h-0 ${relleno} ${clase} ${colorTexto ? 'vp-color-texto' : ''}`} style={estilo}>{conMarco}</div>;
}

/** true si sobre ese color se lee mejor la letra blanca. */
export function esOscuro(hex: string): boolean {
  // 'degradado': el de la marca (magenta), con letra blanca.
  if (hex === 'degradado') return true;
  return contraste(hex, '#FFFFFF') > contraste(hex, '#241A20');
}

/** Fondos del bloque. El oscuro cambia los colores del texto (ver globals.css). */
const CLASE_FONDO: Record<NonNullable<Bloque['fondo']>, string> = {
  tinte: 'bg-tinte',
  recuadro: 'border border-linea-fuerte',
  oscuro: 'vp-fondo-oscuro',
};

function VistaGrafico({ bloque, presentacion, periodo }: Contexto & { bloque: BloqueGrafico }) {
  const conjunto = conjuntoDe(presentacion, bloque.datos);
  const filas = filasDe(conjunto, periodo);
  if (!conjunto || !filas?.length) return <SinDatos periodo={periodo} />;
  return <Grafico bloque={bloque} conjunto={conjunto} filas={filas} tema={presentacion.tema} />;
}

function VistaTabla({ bloque, presentacion, periodo }: Contexto & { bloque: BloqueTabla }) {
  const conjunto = conjuntoDe(presentacion, bloque.datos);
  const tabla = conjunto ? armarTabla(presentacion, bloque, conjunto, periodo) : null;
  if (!tabla) return <SinDatos periodo={periodo} />;
  return <Tabla tabla={tabla} resaltar={bloque.resaltar} />;
}

/** Texto con aspecto de número ("$101.110 mil M", "↑ 0,5%"): va a la derecha. */
const pareceNumero = (v: Fila[string]) => typeof v === 'string' && /^[\s$+\-−↑↓(]*\d/.test(v);

function Celda({ valor, columna }: { valor: Fila[string]; columna: ColumnaVista['columna'] }) {
  if (columna.signo && typeof valor === 'number') {
    const texto = formatear(valor, columna);
    return <span style={{ color: valor > 0 ? POSITIVO : valor < 0 ? NEGATIVO : undefined }}>{valor > 0 ? `+${texto}` : texto}</span>;
  }
  return <>{formatear(valor, columna)}</>;
}

function Tabla({ tabla, resaltar }: { tabla: TablaArmada; resaltar?: Resaltado }) {
  // Las filas se reparten el alto disponible para que la tabla quepa completa
  // en la diapositiva; solo aparece desplazamiento si hay demasiadas filas.
  const [caja, { alto }] = useMedida<HTMLDivElement>();
  const escala = useContext(EscalaLetra);
  const { columnas, filas, grupos } = tabla;
  // Densa: muchas columnas, o poco alto para tantas filas (como en una cuadrícula).
  const densa = columnas.length > 10 || (alto > 0 && (alto - (grupos ? 92 : 46)) / filas.length < 26);
  const altoEncabezado = densa ? 34 : 46;
  const encabezados = grupos ? altoEncabezado * 2 : altoEncabezado;
  const minimo = densa ? 21 : 26;
  const altoFila = Math.min(54, Math.max(minimo, Math.floor((alto - encabezados - 2) / filas.length)));
  const letra = escala * (densa
    ? (altoFila >= 30 ? 14 : altoFila >= 26 ? 13 : 12)
    : (altoFila >= 40 ? 18 : altoFila >= 34 ? 17 : altoFila >= 29 ? 15 : 13.5));
  const margen = densa ? 'px-[7px]' : 'px-[18px]';
  const letraEncabezado = densa ? 'text-[length:calc(12.5px*var(--vp-letra,1))]' : 'text-[length:calc(15px*var(--vp-letra,1))]';

  // Alineación: la primera columna de texto a la izquierda; números (y textos
  // con forma de número) a la derecha.
  const derecha = columnas.map((c, j) => {
    if (c.columna.tipo !== 'texto') return true;
    if (j === 0) return false;
    const valores = filas.flatMap((f) => (f.tipo === 'datos' && f.fila[c.clave] !== null && f.fila[c.clave] !== '' ? [f.fila[c.clave]] : []));
    return valores.length > 0 && valores.every(pareceNumero);
  });
  const alinear = (j: number) => (derecha[j] ? 'text-right' : 'text-left');
  const separador = (j: number) => (grupos && j > 0 && columnas[j].columna.grupo !== columnas[j - 1].columna.grupo ? 'border-l border-linea' : '');

  return (
    <div ref={caja} className="h-full overflow-auto rounded-[10px] border border-linea">
      <table className="w-full border-collapse">
        <thead className="sticky top-0 z-[1] bg-white">
          {grupos && (
            <tr style={{ height: altoEncabezado }}>
              {(() => {
                let inicio = 0;
                return grupos.map((g, i) => {
                  const desde = inicio;
                  inicio += g.columnas;
                  if (g.nombre === null) {
                    return columnas.slice(desde, desde + g.columnas).map((c, k) => (
                      <th key={`${i}-${k}`} rowSpan={2} scope="col" className={`border-b border-linea-fuerte ${margen} ${letraEncabezado} font-semibold text-tinta-suave ${alinear(desde + k)} ${separador(desde + k)}`}>
                        {c.columna.nombre}
                      </th>
                    ));
                  }
                  return (
                    <th key={i} colSpan={g.columnas} scope="colgroup" className={`border-b border-linea ${margen} text-center ${letraEncabezado} font-bold uppercase tracking-[0.04em] text-primario ${desde > 0 ? 'border-l' : ''}`}>
                      {g.nombre}
                    </th>
                  );
                });
              })()}
            </tr>
          )}
          <tr style={{ height: altoEncabezado }}>
            {columnas.map((c, j) => (grupos && !c.columna.grupo?.trim() ? null : (
              <th key={c.clave} scope="col" className={`border-b border-linea-fuerte ${margen} ${letraEncabezado} font-semibold text-tinta-suave ${alinear(j)} ${separador(j)}`}>
                {c.columna.nombre}
              </th>
            )))}
          </tr>
        </thead>
        <tbody style={{ fontSize: letra }}>
          {filas.map((f, i) => {
            const ultima = i === filas.length - 1;
            if (f.tipo === 'seccion') {
              return (
                <tr key={i} style={{ height: altoFila }} className="bg-fondo-app">
                  <th colSpan={columnas.length} scope="rowgroup" className={`${margen} border-b border-linea text-left text-[0.85em] font-bold uppercase tracking-[0.06em] text-tinta`}>
                    {f.titulo}
                  </th>
                </tr>
              );
            }
            const destacada = resaltar && String(f.fila[resaltar.columna]) === resaltar.valor;
            // Fila de totales ("Total", "Total general", "Total promedio:"): en
            // negrita, con una línea arriba, y sin "—" en lo que no tiene valor.
            const total = esFilaTotal(String(f.fila[columnas[0]?.clave] ?? ''));
            return (
              <tr key={i} style={{ height: altoFila }} className={destacada ? 'bg-tinte font-semibold' : total ? 'bg-fondo-app font-bold' : 'hover:bg-fondo-app'}>
                {columnas.map((c, j) => (
                  <td
                    key={c.clave}
                    className={`${margen} ${ultima ? '' : 'border-b border-linea'} ${total ? 'border-t-2 border-t-linea-fuerte' : ''} ${alinear(j)} ${derecha[j] ? 'whitespace-nowrap' : ''} ${separador(j)} ${c.calculada ? 'text-[0.9em]' : ''} ${destacada && j === 0 ? 'text-primario' : ''}`}
                    style={destacada && j === 0 ? { boxShadow: 'inset 4px 0 0 var(--vp-primario)' } : undefined}
                  >
                    {total && (f.fila[c.clave] === null || f.fila[c.clave] === undefined) ? null : <Celda valor={f.fila[c.clave]} columna={c.columna} />}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** "Total", "Total general", "Total promedio:", "Totales"... (2026-12-16). */
export const esFilaTotal = (texto: string) => /^\s*(total(es)?|gran total)\b/i.test(texto);

/** "**así**" se escribe en negrita y "{azul:así}" en color (ver formatoTexto.ts). */
export function ConNegritas({ texto }: { texto: string }) {
  return (
    <>
      {trozos(texto).map((t, i) => {
        if (!t.negrita && !t.color) return <Fragment key={i}>{t.texto}</Fragment>;
        const estilo = t.color ? { color: t.color } : undefined;
        return t.negrita
          ? <strong key={i} className="font-bold" style={estilo}>{t.texto}</strong>
          : <span key={i} style={estilo}>{t.texto}</span>;
      })}
    </>
  );
}

/** Párrafos, viñetas ("- ") y líneas grandes ("# ") de un texto. */
export function partesDeTexto(contenido: string): { tipo: 'parrafo' | 'lista' | 'grande'; lineas: string[] }[] {
  const partes: { tipo: 'parrafo' | 'lista' | 'grande'; lineas: string[] }[] = [];
  for (const linea of contenido.split('\n')) {
    const texto = linea.trim();
    if (!texto) continue;
    if (texto.startsWith('# ')) {
      partes.push({ tipo: 'grande', lineas: [texto.slice(2)] });
      continue;
    }
    const esVineta = texto.startsWith('- ');
    const ultima = partes[partes.length - 1];
    if (esVineta && ultima?.tipo === 'lista') ultima.lineas.push(texto.slice(2));
    else partes.push({ tipo: esVineta ? 'lista' : 'parrafo', lineas: [esVineta ? texto.slice(2) : texto] });
  }
  return partes;
}

function VistaTexto({ bloque, periodo }: Contexto & { bloque: BloqueTexto }) {
  const [medir, { ancho }] = useMedida<HTMLDivElement>();
  const contenido = valorDe(bloque.contenido, periodo);
  // En una caja angosta (cuadrícula, lateral) la letra baja un poco; si aun
  // así no cabe, se achica hasta que quepa.
  const chico = ancho > 0 && ancho < 640;
  const [ajustar, tamano, alMinimo] = useAjuste<HTMLDivElement>(contenido ?? '', chico ? 18 : 23);
  if (!contenido?.trim()) return <SinDatos periodo={periodo} que="texto" />;

  const partes = partesDeTexto(conMes(contenido, periodo));
  const caja = (el: HTMLDivElement | null) => {
    medir(el);
    ajustar(el);
  };

  return (
    // Sin barra de desplazamiento mientras se ajusta (la barra cambia el ancho y
    // haría volver a empezar); solo si al mínimo aún no cabe.
    <div ref={caja} className={`h-full max-w-[1040px] leading-[1.5] text-tinta [&>*:last-child]:mb-0 ${alMinimo ? 'overflow-auto' : 'overflow-hidden'}`} style={{ fontSize: tamano }}>
      {partes.map((parte, i) => {
        if (parte.tipo === 'grande') {
          return <p key={i} className="mb-[0.4em] font-bold leading-[1.15] tracking-[-0.02em]" style={{ fontSize: '2.2em' }}><ConNegritas texto={parte.lineas[0]} /></p>;
        }
        if (parte.tipo === 'lista') {
          return (
            <ul key={i} className="mb-[0.7em] space-y-[0.55em]">
              {parte.lineas.map((linea, j) => (
                <li key={j} className="relative pl-[1.3em]">
                  <span aria-hidden className="absolute left-0 top-[0.55em] h-[0.4em] w-[0.4em] rounded-full bg-primario" />
                  <ConNegritas texto={linea} />
                </li>
              ))}
            </ul>
          );
        }
        return <p key={i} className="mb-[0.7em]"><ConNegritas texto={parte.lineas[0]} /></p>;
      })}
    </div>
  );
}

function VistaCifras({ bloque, presentacion, periodo }: Contexto & { bloque: BloqueCifras }) {
  const [caja, { ancho, alto }] = useMedida<HTMLDivElement>();
  const escala = useContext(EscalaLetra);
  const cifras = valorDe(bloque.cifras, periodo);
  if (!cifras?.length) return <SinDatos periodo={periodo} que="cifras" />;

  const vistas = cifras.map((c) => ({ etiqueta: c.etiqueta, ...resolverCifra(presentacion, c, periodo) }));
  // Todas salen de los datos y el mes no los tiene: el aviso de siempre.
  if (vistas.every((v) => v.sinDato)) return <SinDatos periodo={periodo} />;
  // Una al lado de la otra si caben (al menos 190 px cada una); si no, una
  // debajo de la otra, como en el costado de una diapositiva.
  const cuadros = bloque.estilo?.cuadros;
  const vertical = ancho > 0 && ancho / cifras.length < 190;
  // En una franja baja (disposición libre) el número se achica para caber.
  const base = vertical ? (alto > 0 && alto / cifras.length < 100 ? 30 : 36) : alto > 0 && alto < 95 ? 32 : 46;
  // Y que el número más largo quepa en una línea y en el alto: si no, se
  // salía de su caja y pisaba el bloque de abajo.
  const largo = Math.max(...vistas.map((v) => `${v.valor}${v.unidad ? ` ${v.unidad}` : ''}`.length), 1);
  const anchoColumna = vertical ? ancho - (cuadros ? 40 : 28) : ancho / cifras.length - 56;
  const conDetalle = vistas.some((v) => v.detalle);
  // Una debajo de la otra: lo que le toca a cada una del alto (con cuadros, más apretado).
  const separacion = cuadros ? 12 : 18;
  // (Solo con cuadros: sin ellos queda como siempre.)
  const altoCada = cuadros && vertical && alto > 0 ? (alto - separacion * (cifras.length - 1)) / cifras.length : 0;
  const chica = (!vertical && alto > 0 && alto < 130) || (vertical && altoCada > 0 && altoCada < 92);
  const relleno = cuadros ? (chica ? 12 : 20) : 0;
  const porAncho = anchoColumna > 0 ? anchoColumna / (largo * 0.6) : base;
  const porAlto = !vertical && alto > 0
    ? (alto - (chica ? 20 : 26) - (conDetalle ? (chica ? 22 : 28) : 0) - (cuadros ? 26 : 0)) / 1.12
    // El alto se reparte entre todas; el detalle solo cuenta en las que lo tienen.
    : altoCada > 0
      ? (alto - separacion * (cifras.length - 1) - cifras.length * (relleno + (chica ? 21 : 24) + 4) - vistas.filter((v) => v.detalle).length * (chica ? 21 : 28)) / (cifras.length * 1.12)
      : base;
  // Cuadros muy bajos (muchas cifras en poco alto): la etiqueta a la
  // izquierda y el número a la derecha, en una sola línea por cuadro.
  const enLinea = altoCada > 0 && porAlto < 24;
  // La unidad va a media letra: cuenta la mitad.
  const largoEnLinea = Math.max(...vistas.map((v) => `${v.valor}`.length + (v.unidad ? (v.unidad.length + 1) / 2 : 0)), 1);
  // El tamaño elegido agranda o achica el número, sin que se salga de su caja.
  const valorGrande = enLinea
    ? Math.round(Math.max(14, Math.min(base * escala, (altoCada - relleno) / 1.15, (anchoColumna * 0.55) / (largoEnLinea * 0.6))))
    : Math.round(Math.max(14, Math.min(base * escala, porAncho, porAlto)));

  return (
    <div ref={caja} className="h-full">
      <dl
        className={cuadros
          ? (vertical ? 'flex h-full flex-col justify-center-safe gap-[12px] overflow-hidden' : 'grid h-full gap-[16px]')
          : (vertical ? 'flex h-full flex-col justify-center-safe gap-[18px] border-l border-linea-fuerte pl-[28px]' : 'grid divide-x divide-linea-fuerte')}
        style={vertical ? undefined : { gridTemplateColumns: `repeat(${cifras.length}, minmax(0, 1fr))` }}
      >
        {vistas.map((cifra, i) => (
          // Con cuadros, cada cifra en el suyo (2026-12-16).
          <div
            key={i}
            className={cuadros
              ? `flex min-w-0 shrink-0 ${enLinea ? 'flex-row items-center justify-between gap-[12px]' : 'flex-col justify-center'} px-[20px] ${vertical ? (chica ? 'py-[6px]' : 'py-[10px]') : 'py-[12px]'} ${cuadros.fondo && esOscuro(cuadros.fondo) ? 'vp-color-texto' : ''}`
              : vertical ? '' : 'px-[28px] first:pl-0'}
            style={cuadros ? { ...estiloCuadro(cuadros), ...(enLinea ? { flex: 1, minHeight: 0 } : {}) } : undefined}
            title={enLinea && cifra.detalle ? cifra.detalle : undefined}
          >
            <dt className={`${chica ? 'text-[length:calc(15px*var(--vp-letra,1))]' : 'text-[length:calc(17px*var(--vp-letra,1))]'} ${enLinea ? 'min-w-0 leading-[1.2]' : ''} text-tinta-suave`}>
              {cifra.etiqueta}
              {enLinea && cifra.detalle && <span className="block text-[0.82em] opacity-80">{cifra.detalle}</span>}
            </dt>
            <dd className={`${enLinea ? 'shrink-0 whitespace-nowrap' : 'mt-[4px]'} font-bold leading-[1.1] tracking-[-0.02em] text-tinta`} style={{ fontSize: valorGrande }}>
              {cifra.valor}
              {cifra.unidad && <span className="ml-[0.25em] text-[0.5em] font-semibold tracking-normal text-tinta-suave">{cifra.unidad}</span>}
            </dd>
            {cifra.detalle && !enLinea && <dd className={`${chica ? 'mt-[2px] text-[length:calc(14px*var(--vp-letra,1))]' : 'mt-[6px] text-[length:calc(16px*var(--vp-letra,1))]'} text-tinta-suave`}>{cifra.detalle}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

function VistaTarjetas({ bloque, periodo }: Contexto & { bloque: BloqueTarjetas }) {
  const [medir, { ancho }] = useMedida<HTMLDivElement>();
  const tarjetas = valorDe(bloque.tarjetas, periodo);
  // Lado a lado si cada una tiene al menos 260 px; si no, una debajo de la otra.
  const cuantas = tarjetas?.length ?? 0;
  const columnas = ancho > 0 ? Math.max(1, Math.min(cuantas, Math.floor((ancho + 20) / 280))) : cuantas;
  const [ajustar, tamano, alMinimo] = useAjuste<HTMLDivElement>(`${JSON.stringify(tarjetas ?? null)}|${columnas}`, 17);
  if (!tarjetas?.length) return <SinDatos periodo={periodo} que="tarjetas" />;
  const caja = (el: HTMLDivElement | null) => {
    medir(el);
    ajustar(el);
  };
  return (
    <div ref={caja} className={`h-full ${alMinimo ? 'overflow-auto' : 'overflow-hidden'}`} style={{ fontSize: tamano }}>
      <ul className="grid gap-[1.1em]" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
        {tarjetas.map((t, i) => (
          <li
            key={i}
            className={`rounded-[12px] border border-linea bg-white px-[1.4em] py-[1.1em] ${bloque.estilo?.cuadros?.fondo && esOscuro(bloque.estilo.cuadros.fondo) ? 'vp-color-texto' : ''}`}
            style={bloque.estilo?.cuadros ? estiloCuadro(bloque.estilo.cuadros) : undefined}
          >
            {t.titulo && <p className="text-[1.24em] font-bold leading-[1.25] text-tinta"><ConNegritas texto={conMes(t.titulo, periodo)} /></p>}
            {t.texto && <p className={`${t.titulo ? 'mt-[0.45em]' : ''} whitespace-pre-line leading-[1.5] text-tinta-suave`}><ConNegritas texto={conMes(t.texto, periodo)} /></p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
