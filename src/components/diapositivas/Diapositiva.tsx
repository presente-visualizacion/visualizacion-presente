'use client';

import { ConNegritas, esOscuro, VistaBloque } from '@/components/bloques/Bloques';
import { EscalaLetra, FuenteActual } from '@/components/bloques/graficoComun';
import { fuenteCss } from '@/lib/fuentes';
import { Logo } from '@/components/Logo';
import { COLUMNAS_LIBRE, FILAS_LIBRE, MEDIO_X, MEDIO_Y, ubicacionesEfectivas } from '@/lib/disposicion';

export { MEDIO_X, MEDIO_Y } from '@/lib/disposicion';
import { conMes, nombrePeriodo } from '@/lib/periodos';
import { visibleEn } from '@/lib/bloques';
import { altoEncabezado, modoZona, TITULO_EN_HOJA, ubicacionTitulo } from '@/lib/encabezado';
import type { Diapositiva as TipoDiapositiva, IdPeriodo, Presentacion } from '@/lib/tipos';

// Todas las diapositivas se dibujan sobre un lienzo fijo de 1280 x 720 px que
// luego se escala al tamaño disponible (ver Lienzo). Por eso las medidas de
// este archivo y de los bloques están en px: son px del lienzo, no de pantalla.
export const ANCHO = 1280;
export const ALTO = 720;

interface Props {
  presentacion: Presentacion;
  diapositiva: TipoDiapositiva;
  periodo: IdPeriodo;
  numero: number;
}

export function Diapositiva(props: Props) {
  const { diapositiva, presentacion } = props;
  const css = fuenteCss(presentacion.tema.fuente);
  const vista = diapositiva.tipo === 'portada' ? <Portada {...props} /> : diapositiva.tipo === 'cierre' ? <Cierre {...props} /> : <Contenido {...props} />;
  // Tamaño de letra: el de toda la presentación y, para el título, también el
  // de esta diapositiva (ver "Tamaño de letra" en PLAN.md).
  const escala = (presentacion.tema.letra ?? 100) / 100;
  const escalaTitulo = escala * (diapositiva.letra ?? 100) / 100;
  const estilo = { fontFamily: css, '--vp-letra': escala, '--vp-letra-titulo': escalaTitulo } as React.CSSProperties;
  return (
    <FuenteActual.Provider value={css}>
      <EscalaLetra.Provider value={escala}>
        <div className="h-full w-full" style={estilo}>{vista}</div>
      </EscalaLetra.Provider>
    </FuenteActual.Provider>
  );
}

function PanelMarca({ logo }: { logo: string }) {
  return (
    <div className="flex h-full w-[470px] shrink-0 items-center justify-center" style={{ background: 'var(--vp-degradado)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="Presente Fondo de Empleados" className="w-[330px]" />
    </div>
  );
}

/** Fondo elegido para la diapositiva y, si es oscuro, letra clara. */
function fondoDe(d: TipoDiapositiva): { className: string; style?: React.CSSProperties } {
  if (!d.fondo) return { className: 'bg-white' };
  const oscuro = esOscuro(d.fondo);
  return {
    className: oscuro ? 'vp-color-texto' : '',
    style: { background: d.fondo === 'degradado' ? 'var(--vp-degradado-diagonal)' : d.fondo, ...(oscuro ? { '--vp-texto': '#FFFFFF' } : {}) } as React.CSSProperties,
  };
}

/**
 * Portada y cierre con el degradado de la marca (2026-12-16), como las del
 * PowerPoint de Presente: todo el fondo magenta, logo y letra blancos, centrados.
 */
function DeMarca({ diapositiva, periodo, cierre }: Props & { cierre: boolean }) {
  const fondo = fondoDe(diapositiva);
  const logo = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo-presente-blanco.png" alt="Presente Fondo de Empleados" className={cierre ? 'mt-[56px] w-[300px]' : 'mb-[64px] w-[420px]'} />
  );
  return (
    <div className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-[96px] text-center ${fondo.className}`} style={fondo.style}>
      <AnillosMarca />
      {!cierre && logo}
      <h1 className="relative text-[length:calc(78px*var(--vp-letra-titulo,1))] font-bold leading-[1.04] tracking-[-0.03em] text-white"><ConNegritas texto={conMes(diapositiva.titulo, periodo)} /></h1>
      {diapositiva.subtitulo && <p className="relative mt-[22px] text-[length:calc(32px*var(--vp-letra-titulo,1))] font-medium text-white/85"><ConNegritas texto={conMes(diapositiva.subtitulo, periodo)} /></p>}
      {cierre && logo}
    </div>
  );
}

/** Los arcos claros de las diapositivas de Presente, de adorno. */
function AnillosMarca() {
  return (
    <svg aria-hidden viewBox="0 0 1280 720" className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
      <circle cx="1180" cy="140" r="330" fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="46" />
      <circle cx="90" cy="690" r="230" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="34" />
    </svg>
  );
}

function Portada({ presentacion, diapositiva, periodo, numero }: Props) {
  if (diapositiva.fondo === 'degradado') return <DeMarca presentacion={presentacion} diapositiva={diapositiva} periodo={periodo} numero={numero} cierre={false} />;
  const fondo = fondoDe(diapositiva);
  return (
    <div className={`flex h-full w-full ${fondo.className}`} style={fondo.style}>
      <PanelMarca logo={presentacion.tema.logo} />
      <div className="flex min-w-0 flex-1 flex-col justify-center px-[76px]">
        <h1 className="text-[length:calc(78px*var(--vp-letra-titulo,1))] font-bold leading-[1.02] tracking-[-0.03em] text-tinta"><ConNegritas texto={conMes(diapositiva.titulo, periodo)} /></h1>
        {diapositiva.subtitulo && <p className="mt-[22px] text-[length:calc(34px*var(--vp-letra-titulo,1))] font-medium text-primario"><ConNegritas texto={conMes(diapositiva.subtitulo, periodo)} /></p>}
      </div>
    </div>
  );
}

function Cierre({ presentacion, diapositiva, periodo, numero }: Props) {
  if (diapositiva.fondo === 'degradado') return <DeMarca presentacion={presentacion} diapositiva={diapositiva} periodo={periodo} numero={numero} cierre />;
  const fondo = fondoDe(diapositiva);
  return (
    <div className={`flex h-full w-full ${fondo.className}`} style={fondo.style}>
      <div className="flex min-w-0 flex-1 flex-col justify-center px-[76px]">
        <h1 className="text-[length:calc(78px*var(--vp-letra-titulo,1))] font-bold leading-[1.02] tracking-[-0.03em] text-tinta"><ConNegritas texto={conMes(diapositiva.titulo, periodo)} /></h1>
        {diapositiva.subtitulo && <p className="mt-[22px] text-[length:calc(30px*var(--vp-letra-titulo,1))] font-medium text-tinta-suave"><ConNegritas texto={conMes(diapositiva.subtitulo, periodo)} /></p>}
      </div>
      <PanelMarca logo={presentacion.tema.logo} />
    </div>
  );
}

function Contenido({ presentacion, diapositiva, periodo, numero }: Props) {
  const { disposicion = 'una' } = diapositiva;
  // Los bloques quitados de este mes no se ven (ver src/lib/bloques.ts). En
  // la libre, cada uno conserva su lugar (se calcula con todos).
  const lugaresTodos = disposicion === 'libre' ? ubicacionesEfectivas(diapositiva.bloques) : [];
  const conLugar = diapositiva.bloques.map((b, i) => ({ b, u: lugaresTodos[i] })).filter((x) => visibleEn(x.b, periodo));
  const bloques = conLugar.map((x) => x.b);
  const vista = (indice: number) => <VistaBloque bloque={bloques[indice]} presentacion={presentacion} periodo={periodo} />;

  // Zona del título (2026-12-16): siempre del mismo alto, para que los bloques
  // empiecen a la misma altura en todas las diapositivas; con la zona
  // "abierta", los bloques pueden ir también ahí, y con la hoja libre
  // (2026-12-17) todo va en cualquier lugar, también el título (ver
  // src/lib/encabezado.ts).
  const enc = diapositiva.encabezado;
  const modo = modoZona(diapositiva);
  const abierta = modo === 'abierta';
  const hoja = modo === 'hoja';
  // Figuras de fondo: las primeras, antes de cualquier otro bloque (ver abajo).
  const deFondo = bloques.findIndex((b) => b.tipo !== 'figura');
  const zTitulo = 2 * (deFondo < 0 ? bloques.length : deFondo) + 1;
  const linea = enc?.linea ?? 'degradado';
  const estiloLinea = linea === 'degradado' ? 'var(--vp-degradado)' : linea;
  const textoTitulo = (
    <>
      {linea !== 'ninguna' && <span aria-hidden className="w-[6px] shrink-0 rounded-full" style={{ background: estiloLinea }} />}
      <div className="min-w-0">
        <h2 className="text-[length:calc(38px*var(--vp-letra-titulo,1))] font-bold leading-[1.12] tracking-[-0.02em] text-tinta" style={enc?.colorTitulo ? { color: enc.colorTitulo } : undefined}><ConNegritas texto={conMes(diapositiva.titulo, periodo)} /></h2>
        {diapositiva.subtitulo && <p className="mt-[5px] text-[length:calc(19px*var(--vp-letra-titulo,1))] text-tinta-suave" style={enc?.colorSubtitulo ? { color: enc.colorSubtitulo, opacity: 1 } : undefined}><ConNegritas texto={conMes(diapositiva.subtitulo, periodo)} /></p>}
      </div>
    </>
  );

  let cuerpo: React.ReactNode;
  if (disposicion === 'columnas') {
    cuerpo = (
      <div className="grid h-full gap-[32px]" style={{ gridTemplateColumns: `repeat(${bloques.length}, minmax(0, 1fr))` }}>
        {bloques.map((b, i) => <div key={b.id} className="min-h-0 min-w-0">{vista(i)}</div>)}
      </div>
    );
  } else if (disposicion === 'filas') {
    cuerpo = (
      <div className="flex h-full flex-col gap-[30px]">
        {bloques.map((b, i) => <div key={b.id} className={i === bloques.length - 1 ? 'min-h-0 flex-1' : 'shrink-0'}>{vista(i)}</div>)}
      </div>
    );
  } else if (disposicion === 'principal-lateral') {
    cuerpo = (
      // Un costado solo de cifras queda angosto, para que el principal tenga más espacio.
      <div
        className="grid h-full gap-[32px]"
        style={{ gridTemplateColumns: bloques.length > 1 && bloques.slice(1).every((b) => b.tipo === 'cifras') ? 'minmax(0, 1fr) 300px' : 'minmax(0, 2fr) minmax(0, 1fr)' }}
      >
        <div className="min-h-0 min-w-0">{bloques[0] && vista(0)}</div>
        <div className="flex min-h-0 min-w-0 flex-col gap-[24px]">
          {bloques.slice(1).map((b, i) => <div key={b.id} className="min-h-0 flex-1">{vista(i + 1)}</div>)}
        </div>
      </div>
    );
  } else if (disposicion === 'libre') {
    // Cada bloque en su rectángulo de una cuadrícula fina de 48 x 32 (lo que
    // se ve es lo que se arrastra en el editor; ver "Cuadrícula fina" en
    // PLAN.md). Sin huecos entre casillas: cada bloque deja medio espacio a
    // cada lado (14 px a los lados, 7 arriba y abajo) y la cuadrícula se
    // estira ese medio espacio por fuera, así los bordes siguen alineados con
    // el título y entre dos bloques vecinos quedan 28 x 14 px.
    const lugares = conLugar.map((x) => x.u);
    cuerpo = (
      <div
        className="grid"
        style={{
          margin: `-${MEDIO_Y}px -${MEDIO_X}px`,
          width: `calc(100% + ${2 * MEDIO_X}px)`,
          height: `calc(100% + ${2 * MEDIO_Y}px)`,
          gridTemplateColumns: `repeat(${COLUMNAS_LIBRE}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${FILAS_LIBRE}, minmax(0, 1fr))`,
        }}
      >
        {hoja && (() => {
          // Hoja libre: el título es una pieza más de la cuadrícula.
          const u = ubicacionTitulo(diapositiva, presentacion);
          return (
            <div className="relative min-h-0 min-w-0" style={{ gridColumn: `${u.columna} / span ${u.ancho}`, gridRow: `${u.fila} / span ${u.alto}`, padding: `${MEDIO_Y}px ${MEDIO_X}px`, zIndex: zTitulo }}>
              <header data-vp-bloque={TITULO_EN_HOJA} className="flex h-full min-h-0 gap-[20px]">{textoTitulo}</header>
            </div>
          );
        })()}
        {bloques.map((b, i) => {
          const u = lugares[i];
          // Cada bloque encima del anterior; las figuras de fondo (las que van
          // antes de todo lo demás) quedan además detrás del título.
          return (
            <div key={b.id} className="relative min-h-0 min-w-0" style={{ gridColumn: `${u.columna} / span ${u.ancho}`, gridRow: `${u.fila} / span ${u.alto}`, padding: `${MEDIO_Y}px ${MEDIO_X}px`, zIndex: 2 * (i + 1) }}>
              {vista(i)}
            </div>
          );
        })}
      </div>
    );
  } else if (disposicion === 'cuadricula') {
    // Cada bloque en un recuadro, de a dos por fila.
    cuerpo = (
      <div className="grid h-full grid-cols-2 gap-[22px]" style={{ gridTemplateRows: `repeat(${Math.max(1, Math.ceil(bloques.length / 2))}, minmax(0, 1fr))` }}>
        {bloques.map((b, i) => (
          <div key={b.id} className="min-h-0 min-w-0 rounded-[14px] border border-linea px-[24px] py-[18px]">{vista(i)}</div>
        ))}
      </div>
    );
  } else {
    cuerpo = <div className="h-full min-h-0">{bloques[0] && vista(0)}</div>;
  }

  const fondo = fondoDe(diapositiva);
  return (
    // `isolate`: las capas de los bloques (zIndex) quedan dentro de la
    // diapositiva; si no, tapaban el marco del editor que va encima.
    <div className={`relative isolate flex h-full w-full flex-col px-[64px] pb-[26px] pt-[46px] ${fondo.className}`} style={fondo.style}>
      {!hoja && (
        <header
          data-vp-encabezado
          className={`flex shrink-0 gap-[20px] ${abierta ? 'absolute left-[64px] right-[64px] top-[46px]' : ''}`}
          style={{ minHeight: altoEncabezado(diapositiva, presentacion), ...(abierta ? { height: altoEncabezado(diapositiva, presentacion), zIndex: zTitulo } : {}) }}
        >
          {textoTitulo}
        </header>
      )}
      {/* Hoja libre: la cuadrícula cubre toda la hoja (los bloques dejan su medio espacio en el borde). */}
      <div
        data-vp-cuerpo
        className={hoja ? 'absolute' : `relative min-h-0 flex-1 ${abierta ? '' : 'mt-[28px]'}`}
        style={hoja ? { inset: `${MEDIO_Y}px ${MEDIO_X}px` } : undefined}
      >
        {cuerpo}
      </div>
      <footer
        className={`flex shrink-0 items-center gap-[20px] text-[length:calc(15px*var(--vp-letra,1))] text-tinta-suave ${hoja ? 'absolute bottom-[26px] left-[64px] right-[64px]' : 'mt-[18px]'}`}
      >
        <Logo alto={26} src={presentacion.tema.logo} />
        <span className="ml-auto">{nombrePeriodo(periodo)}</span>
        <span className="min-w-[24px] text-right font-semibold text-tinta">{numero > 0 ? numero : ''}</span>
      </footer>
    </div>
  );
}
