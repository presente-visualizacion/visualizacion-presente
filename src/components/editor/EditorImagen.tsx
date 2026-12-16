'use client';

// Panel de un bloque de imagen: subir o cambiar la imagen (elegir archivo,
// arrastrarla o pegarla), describirla y elegir si se ve entera o llena el
// cuadro. Ver "Imágenes" en PLAN.md.

import { useRef, useState } from 'react';
import { ImageUp } from 'lucide-react';
import type { Operacion } from '@/lib/edicion/operaciones';
import { ruta } from '@/lib/imagenes';
import type { BloqueImagen } from '@/lib/tipos';
import { Campo, CLASE_BOTON, Opcion } from './piezas';
import { ErrorImagen, subirImagen } from './subirImagen';

export function EditorImagen({ bloque, cambiar }: { bloque: BloqueImagen; cambiar: (ops: Operacion | Operacion[], grupo?: string) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [encima, setEncima] = useState(false);
  const valor = { imagen: bloque.imagen, ...(bloque.alt ? { alt: bloque.alt } : {}), ...(bloque.ajuste ? { ajuste: bloque.ajuste } : {}) };

  const subir = async (archivo: Blob | null | undefined) => {
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      setError('Ese archivo no es una imagen.');
      return;
    }
    setSubiendo(true);
    setError(null);
    try {
      const id = await subirImagen(archivo);
      const nombre = archivo instanceof File ? archivo.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, 120) : '';
      cambiar({ op: 'imagen.poner', bloque: bloque.id, valor: { ...valor, imagen: id, ...(!bloque.alt && nombre ? { alt: nombre } : {}) } });
    } catch (e) {
      setError(e instanceof ErrorImagen ? e.message : 'No se pudo subir la imagen. Intenta de nuevo.');
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => {
          e.preventDefault();
          setEncima(false);
          void subir(e.dataTransfer.files[0]);
        }}
        onPaste={(e) => {
          const archivo = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'))?.getAsFile();
          if (archivo) {
            e.preventDefault();
            void subir(archivo);
          }
        }}
        tabIndex={0}
        aria-label="Imagen: elige un archivo, arrástralo aquí o pégalo con Ctrl+V"
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed p-4 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primario ${encima ? 'border-primario bg-tinte' : 'border-linea-fuerte'}`}
      >
        {bloque.imagen ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ruta(bloque.imagen)} alt={bloque.alt ?? ''} className="max-h-40 max-w-full rounded-md object-contain" />
        ) : (
          <ImageUp size={32} className="text-tinta-suave" aria-hidden />
        )}
        <button type="button" className={CLASE_BOTON} onClick={() => entrada.current?.click()} disabled={subiendo}>
          <ImageUp size={16} aria-hidden /> {subiendo ? 'Subiendo…' : bloque.imagen ? 'Cambiar imagen' : 'Subir imagen'}
        </button>
        <p className="text-[13px] leading-snug text-tinta-suave">PNG, JPG o WebP. También puedes arrastrarla aquí o copiarla y pegarla (Ctrl+V) con este cuadro elegido.</p>
        <input
          ref={entrada}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            e.target.value = '';
            void subir(archivo);
          }}
        />
      </div>
      {error && <p role="alert" className="rounded-lg bg-[#FDECEC] p-2.5 text-[13px] text-[#8E1015]">{error}</p>}
      {bloque.imagen && (
        <>
          <Campo
            etiqueta="Qué muestra (descripción)"
            valor={bloque.alt ?? ''}
            maximo={200}
            marcador="Por ejemplo: Logo de Addi"
            nota="La leen los lectores de pantalla y se ve si la imagen no carga."
            onCambiar={(alt) => cambiar({ op: 'imagen.poner', bloque: bloque.id, valor: { ...valor, alt: alt || undefined } }, `alt-${bloque.id}`)}
          />
          <Opcion
            etiqueta="En el cuadro"
            valor={bloque.ajuste ?? 'contener'}
            opciones={[
              { valor: 'contener', nombre: 'Verla entera' },
              { valor: 'cubrir', nombre: 'Llenar el cuadro (recorta los bordes)' },
            ]}
            onCambiar={(ajuste) => cambiar({ op: 'imagen.poner', bloque: bloque.id, valor: { ...valor, ajuste } })}
          />
        </>
      )}
    </div>
  );
}
