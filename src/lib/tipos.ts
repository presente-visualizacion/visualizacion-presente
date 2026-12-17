// Modelo de datos de Visualización Presente.
//
// Una presentación tiene una estructura compartida (diapositivas y bloques) y
// datos que pueden variar por período (mes). La barra de meses solo cambia qué
// período se muestra; la estructura es la misma en todos.

/** Identificador de período con forma "AAAA-MM", por ejemplo "2026-09". */
export type IdPeriodo = string;

export interface Tema {
  /** Color principal de marca (títulos, mes activo, serie destacada). */
  primario: string;
  /** Degradado de marca, de arriba hacia abajo. */
  degradado: string[];
  /** Colores de las series de los gráficos, en orden fijo. */
  series: string[];
  /** Color de las barras o filas que no están destacadas. */
  neutro: string;
  /** Logo blanco con fondo transparente (se muestra sobre el degradado). */
  logo: string;
  /** Tipo de letra de las diapositivas (clave de src/lib/fuentes.ts). Si falta, Figtree. */
  fuente?: string;
  /** Tamaño de toda la letra, en %: 100 es el de siempre (ver TOPES.letra). */
  letra?: number;
}

export type TipoColumna = 'texto' | 'numero' | 'porcentaje' | 'moneda';

export interface Columna {
  clave: string;
  nombre: string;
  tipo: TipoColumna;
  decimales?: number;
  /** Texto que acompaña al valor, por ejemplo "millones". */
  unidad?: string;
  /** En tablas: encabezado agrupado que va sobre esta columna ("Vivienda VIS"). */
  grupo?: string;
  /** En tablas: "+" delante de los positivos, en verde; los negativos en rojo. */
  signo?: boolean;
}

export type Fila = Record<string, string | number | null>;

/** Cómo se muestra una fecha leída de Excel: "31/10/2026", "Oct 26" o "2026". */
export type FormatoFecha = 'dia' | 'mes' | 'anio';

/**
 * De dónde salieron los datos la última vez que se cargaron desde Excel. Se
 * recuerda para proponer lo mismo con el archivo del mes siguiente (ver
 * "Diseño de la etapa 3" en PLAN.md).
 */
export interface OrigenExcel {
  /** Nombre del último archivo cargado, solo para mostrarlo. */
  archivo: string;
  hoja: string;
  /** Encabezados en una fila (lo normal) o en una columna. */
  orientacion: 'filas' | 'columnas';
  /** Número de esa fila o columna, desde 1 como en Excel. */
  encabezados: number;
  /** De qué encabezado del archivo sale cada columna del conjunto. */
  columnas: { clave: string; encabezado: string; fechas?: FormatoFecha }[];
  /** Leer hasta la primera fila vacía o todas las filas. */
  hasta: 'vacia' | 'final';
  /** Dar vuelta el orden de las filas. */
  invertir?: boolean;
  /** Si hay más filas que el tope: cuáles se quedan. */
  sobrantes?: 'primeras' | 'ultimas';
  /** Fecha y hora de la última carga (ISO). */
  cargado: string;
  /** Mes en que se cargó; null si los datos son iguales en todos los meses. */
  periodo: IdPeriodo | null;
}

export interface ConjuntoDatos {
  id: string;
  nombre: string;
  columnas: Columna[];
  /** true: hay un juego de filas por mes. false: las mismas filas en todos los meses. */
  porPeriodo: boolean;
  filas?: Fila[];
  filasPorPeriodo?: Record<IdPeriodo, Fila[]>;
  /** Configuración de la última carga desde Excel (etapa 3). */
  origen?: OrigenExcel;
}

/** Valor que puede ser único o distinto en cada mes. */
export interface PorPeriodo<T> {
  porPeriodo: boolean;
  valor?: T;
  valores?: Record<IdPeriodo, T>;
}

export interface Serie {
  /** Clave de la columna del conjunto de datos. */
  clave: string;
  /** Color fijo para esta serie. Si falta, se toma del tema según su posición. */
  color?: string;
  /** Solo en el gráfico combinado: si la serie va en barras o en línea. */
  tipo?: 'barras' | 'lineas';
  /** Línea punteada (en líneas, área y las líneas del combinado). */
  punteada?: boolean;
}

export interface Resaltado {
  columna: string;
  valor: string;
}

/**
 * Qué usa cada forma (ver "Tipos de gráfico" en PLAN.md):
 * - lineas, barras, barrasHorizontales, area, radar: eje de categorías y una o más series.
 * - combinado: como barras, pero cada serie dice si va en barras o en línea; misma escala.
 * - circular: el eje nombra las porciones; una serie con los valores.
 * - dispersion: eje numérico (horizontal) y una serie (vertical); `nombres` nombra los puntos.
 * - cascada: el eje es el concepto; una serie con la variación de cada fila.
 */
export type FormaGrafico =
  | 'lineas' | 'barras' | 'barrasHorizontales' | 'area'
  | 'combinado' | 'circular' | 'dispersion' | 'radar' | 'cascada';

/**
 * Fondo del bloque: rosado claro, recuadro con borde, u oscuro (franja de
 * conclusión; solo para texto, cifras y tarjetas).
 */
export type FondoBloque = 'tinte' | 'recuadro' | 'oscuro';

/**
 * Lugar del bloque en la disposición "libre": una cuadrícula de 12 columnas
 * y hasta 8 filas del mismo alto. Todo desde 1, como en Excel.
 */
export interface Ubicacion {
  columna: number;
  ancho: number;
  fila: number;
  alto: number;
}

/**
 * Borde, esquinas, color del título y cuadros de un bloque (2026-12-16).
 * Todo opcional: lo que falta queda como siempre.
 */
export interface EstiloBloque {
  /** Color del título del bloque (#RRGGBB). Si falta, el principal. */
  colorTitulo?: string;
  /** Borde de color alrededor del bloque (#RRGGBB). */
  borde?: string;
  /** Grosor del borde en px del lienzo (1 a 8). Si falta, 2. */
  grosor?: number;
  /** Redondeo de las esquinas del bloque, en px (0 a 60). Si falta, 14. */
  radio?: number;
  /** Cifras y tarjetas: cada una en su propio cuadro, con estos colores. */
  cuadros?: CuadrosBloque;
}

export interface CuadrosBloque {
  /** Fondo de cada cuadro (#RRGGBB). Si falta, blanco. */
  fondo?: string;
  /** Borde de cada cuadro (#RRGGBB). Si falta, gris claro. */
  borde?: string;
  /** Redondeo de las esquinas de cada cuadro, en px. Si falta, 12. */
  radio?: number;
}

/** Lo que comparten todos los bloques. */
interface BaseBloque {
  id: string;
  /** Encabezado chico arriba del bloque. Admite {mes}. */
  titulo?: string;
  /** Texto chico debajo del bloque (fuentes, aclaraciones). Admite {mes}. */
  nota?: string;
  fondo?: FondoBloque;
  /** Color de fondo propio (#RRGGBB). Manda sobre `fondo`. */
  colorFondo?: string;
  /** Color de las letras del bloque (#RRGGBB). Los gráficos conservan el suyo. */
  colorTexto?: string;
  /** Tipo de letra propio del bloque (clave de src/lib/fuentes.ts). Si falta, el de la presentación. */
  fuente?: string;
  /** Tamaño de la letra del bloque, en %, sobre el de la presentación. Si falta, 100. */
  letra?: number;
  /** Solo se usa con la disposición "libre". */
  ubicacion?: Ubicacion;
  /** Borde, esquinas, color del título y cuadros (2026-12-16). */
  estilo?: EstiloBloque;
  /** Bloques con el mismo grupo se eligen y se mueven juntos en la diapositiva. */
  grupo?: string;
  /** Fijo: al editar no se mueve ni cambia de tamaño por accidente. */
  fijo?: boolean;
  /**
   * Meses en los que el bloque no aparece ("quitado de este mes"). En los
   * demás sigue igual. Al agregar un mes copiando otro, se copia también esto.
   */
  ocultoEn?: IdPeriodo[];
}

/** Línea horizontal (o vertical, en barras horizontales) en un valor fijo: "Mínimo 12 %". */
export interface Referencia {
  valor: number;
  etiqueta?: string;
}

export interface BloqueGrafico extends BaseBloque {
  tipo: 'grafico';
  datos: string;
  forma: FormaGrafico;
  ejeX: string;
  series: Serie[];
  apilado?: boolean;
  /** Muestra el valor en la punta de cada barra. */
  etiquetas?: boolean;
  /** Pinta con el color principal las barras cuya columna tenga ese valor. */
  resaltar?: Resaltado;
  /** Cascada: agrega al final una barra con la suma. */
  total?: boolean;
  /** Dispersión: columna de texto con el nombre de cada punto. */
  nombres?: string;
  /** Columna que se escribe debajo de cada categoría del eje ("TPP 18,29%"). */
  detalleEje?: string;
  /**
   * Desde y hasta dónde va el eje de los valores (el vertical; en barras
   * horizontales, el horizontal). Lo que falte se calcula solo. En la misma
   * unidad que los datos: 3 es 3 % si la columna es porcentaje.
   */
  rangoEje?: RangoEje;
  /** Líneas de referencia, punteadas, con su etiqueta. */
  referencias?: Referencia[];
  /**
   * Muestra siempre, debajo del gráfico, lo que sale al pasar el mouse: de la
   * entidad resaltada o, si no hay, del último dato. En el PDF sale solo
   * cuando hay cifras que no se ven en el dibujo.
   */
  detalleFijo?: boolean;
}

export interface RangoEje {
  desde?: number;
  hasta?: number;
}

/**
 * Columna que la tabla calcula y muestra justo después de `columna`:
 * - variacion: el valor del mes menos el del mes anterior que tenga datos,
 *   para la misma fila (misma sección y mismo primer texto).
 * - posicion: 1, 2, 3... dentro de la sección; 'asc' (lo normal) = el menor es 1.
 */
export interface ColumnaCalculada {
  tipo: 'variacion' | 'posicion';
  columna: string;
  orden?: 'asc' | 'desc';
}

export interface BloqueTabla extends BaseBloque {
  tipo: 'tabla';
  datos: string;
  /** Columnas a mostrar, en orden. Si falta, se muestran todas. */
  columnas?: string[];
  resaltar?: Resaltado;
  /** Columna de texto que agrupa las filas: se muestra como fila de título de cada grupo. */
  secciones?: string;
  calculadas?: ColumnaCalculada[];
}

export interface BloqueTexto extends BaseBloque {
  tipo: 'texto';
  /**
   * Párrafos separados por línea en blanco; las líneas que empiezan con "- "
   * son viñetas y las que empiezan con "# ", letra grande. **así** es negrita.
   */
  contenido: PorPeriodo<string>;
}

/** Qué fila de un conjunto: la primera, la última o la que tenga ese valor en esa columna. */
export type SelectorFila = 'primera' | 'ultima' | { columna: string; valor: string };

/** De dónde sale el valor de una cifra cuando no se escribe a mano. */
export interface FuenteCifra {
  conjunto: string;
  columna: string;
  fila: SelectorFila;
  /** Columna de la misma fila que va como detalle (por ejemplo, el mes). */
  detalle?: string;
  /** El detalle muestra la diferencia contra esta otra fila, seguida del detalle escrito. */
  comparar?: SelectorFila;
}

export interface Cifra {
  etiqueta: string;
  /** Lo que se muestra; con `desde`, lo que se muestra si los datos no lo tienen. */
  valor: string;
  detalle?: string;
  desde?: FuenteCifra;
}

export interface BloqueCifras extends BaseBloque {
  tipo: 'cifras';
  cifras: PorPeriodo<Cifra[]>;
}

export interface Tarjeta {
  titulo: string;
  texto: string;
}

/** Recuadros con título y texto, lado a lado (o uno debajo del otro si no caben). */
export interface BloqueTarjetas extends BaseBloque {
  tipo: 'tarjetas';
  tarjetas: PorPeriodo<Tarjeta[]>;
}

/**
 * Imagen subida a la herramienta (2026-12-16): logos, diagramas, fotos. El
 * archivo vive en la tabla `imagenes` y se sirve en /api/imagenes/{id}; el
 * bloque solo guarda el id. Es la misma en todos los meses.
 */
export interface BloqueImagen extends BaseBloque {
  tipo: 'imagen';
  /** Id de la imagen ("img-…"); null mientras no se ha subido. */
  imagen: string | null;
  /** Texto que la describe (para lectores de pantalla y si no carga). */
  alt?: string;
  /** 'contener' (por defecto): se ve entera; 'cubrir': llena el cuadro y recorta. */
  ajuste?: 'contener' | 'cubrir';
}

/** Formas de la figura (2026-12-16). */
export type FormaFigura = 'rectangulo' | 'elipse' | 'linea' | 'lineaVertical' | 'flecha';

/**
 * Figura de adorno: un cuadro o un círculo de color (por ejemplo, detrás de
 * unas cifras), una línea o una flecha. Es la misma en todos los meses.
 */
export interface BloqueFigura extends BaseBloque {
  tipo: 'figura';
  forma: FormaFigura;
  /** Relleno del rectángulo o la elipse; color de la línea o la flecha (#RRGGBB). */
  color?: string;
  /** Borde del rectángulo o la elipse (#RRGGBB). */
  borde?: string;
  /** Grosor del borde, de la línea o de la flecha, en px (1 a 24). Si falta, 2 (4 en la flecha). */
  grosor?: number;
  /** Esquinas del rectángulo, en px. */
  radio?: number;
  /** Hacia dónde apunta la flecha. Si falta, a la derecha. */
  direccion?: 'derecha' | 'izquierda' | 'arriba' | 'abajo';
  /** Texto al centro del rectángulo o la elipse. Admite {mes} y **negrita**. */
  texto?: string;
}

export type Bloque = BloqueGrafico | BloqueTabla | BloqueTexto | BloqueCifras | BloqueTarjetas | BloqueImagen | BloqueFigura;

/**
 * Cómo se reparten los bloques en la diapositiva:
 * - una: el primer bloque ocupa todo.
 * - columnas: todos los bloques lado a lado.
 * - filas: uno debajo del otro; el último ocupa el espacio restante.
 * - principal-lateral: el primero a dos tercios, los demás apilados a la derecha.
 * - cuadricula: dos columnas; los bloques se reparten en filas del mismo alto.
 * - libre: cada bloque dice dónde va y cuánto ocupa (`ubicacion`).
 */
export type Disposicion = 'una' | 'columnas' | 'filas' | 'principal-lateral' | 'cuadricula' | 'libre';

/**
 * La zona del título de una diapositiva de contenido (2026-12-16).
 */
export interface Encabezado {
  /** Línea de la izquierda: #RRGGBB, 'degradado' (si falta) o 'ninguna'. */
  linea?: string;
  /** Color del título y del subtítulo (#RRGGBB). Si falta, los de siempre. */
  colorTitulo?: string;
  colorSubtitulo?: string;
  /**
   * Alto de la zona, en px del lienzo. Si falta, el de siempre (ALTO_TITULO,
   * por el tamaño de letra del título): igual en todas las diapositivas, con
   * o sin subtítulo, para que los bloques empiecen a la misma altura.
   */
  alto?: number;
  /**
   * Zona del título "abierta": no reserva espacio y los bloques pueden ir
   * también ahí (una imagen o una cifra junto al título). Solo con la
   * disposición libre.
   */
  libre?: boolean;
  /**
   * Hoja libre (2026-12-17): los bloques van en toda la hoja, de borde a
   * borde, y el título también se mueve y se estira como un bloque. Manda
   * sobre `libre`. Solo con la disposición libre.
   */
  hoja?: boolean;
  /** Con la hoja libre: dónde va el título, en la cuadrícula de toda la hoja. */
  ubicacion?: Ubicacion;
}

export interface Diapositiva {
  id: string;
  tipo: 'portada' | 'contenido' | 'cierre';
  /** Admite {mes}, que se reemplaza por el mes seleccionado ("Septiembre 2026"). */
  titulo: string;
  subtitulo?: string;
  disposicion?: Disposicion;
  /**
   * Color de fondo de la diapositiva (#RRGGBB), o 'degradado' para el
   * degradado de la marca con letra y logo blancos (2026-12-16). Si falta, blanco.
   */
  fondo?: string;
  /** Oculta: se salta al presentar y en el PDF, pero sigue en la presentación. */
  oculta?: boolean;
  /** Tamaño del título y el subtítulo, en %, sobre el de la presentación. Si falta, 100. */
  letra?: number;
  /**
   * 'fina': las ubicaciones de sus bloques son de la cuadrícula de 48 x 32.
   * Sin esto y con ubicaciones, son de la vieja de 12 x 8 (ver src/lib/rejilla.ts).
   */
  rejilla?: 'fina';
  /** Línea, colores, alto y espacio de la zona del título (2026-12-16). */
  encabezado?: Encabezado;
  bloques: Bloque[];
}

/**
 * Diapositiva quitada de la presentación que queda guardada para volver a
 * ponerla. Lleva copia de los datos que usaba, por si después se borran.
 */
export interface DiapositivaGuardada {
  diapositiva: Diapositiva;
  conjuntos: ConjuntoDatos[];
  /** Cuándo se quitó (ISO). */
  quitada: string;
  /** Id de la diapositiva que tenía antes; null si era la primera. */
  despues: string | null;
}

export interface Presentacion {
  /** Versión del formato, para poder migrarlo más adelante. */
  formato: 1;
  id: string;
  nombre: string;
  descripcion?: string;
  tema: Tema;
  /** Meses disponibles, ordenados del más antiguo al más reciente. */
  periodos: IdPeriodo[];
  diapositivas: Diapositiva[];
  datos: Record<string, ConjuntoDatos>;
  /** Diapositivas quitadas, la más reciente primero. */
  guardadas?: DiapositivaGuardada[];
  actualizado: string;
}

export interface ResumenPresentacion {
  id: string;
  nombre: string;
  descripcion?: string;
  periodos: IdPeriodo[];
  diapositivas: number;
  actualizado: string;
  /** Solo en la lista de eliminadas: cuándo se eliminó. */
  eliminado?: string;
}
