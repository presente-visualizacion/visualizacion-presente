import type { Presentacion } from '../tipos';
import type { Almacen } from './index';
import { resumir } from './resumen';
import comite from '@/datos/semilla/comite-precios.json';
import { migrarPresentacion } from '../rejilla';

/** Presentación de muestra, con datos inventados. */
export const presentacionMuestra = comite as unknown as Presentacion;

const presentaciones: Presentacion[] = [presentacionMuestra];

/** Almacén de solo lectura: se usa en producción mientras no haya base de datos. */
export const almacenMuestra: Almacen = {
  soloLectura: true,
  async listar() {
    return presentaciones.map(resumir);
  },
  async obtener(id) {
    const presentacion = presentaciones.find((p) => p.id === id);
    return presentacion ? { presentacion: migrarPresentacion(presentacion), revision: 1 } : null;
  },
  async revision(id) {
    return presentaciones.some((p) => p.id === id) ? 1 : null;
  },
  async presencia() {
    return 0;
  },
  async guardarImagen() {
    throw new Error('Solo lectura: no hay base de datos conectada.');
  },
  async obtenerImagen() {
    return null;
  },
  async aplicar() {
    throw new Error('El almacén de muestra es de solo lectura.');
  },
  async crear() {
    throw new Error('El almacén de muestra es de solo lectura.');
  },
  async eliminar() {
    throw new Error('El almacén de muestra es de solo lectura.');
  },
  async recuperar() {
    throw new Error('El almacén de muestra es de solo lectura.');
  },
  async listarEliminadas() {
    return [];
  },
  async listarVersiones() {
    return [];
  },
  async obtenerVersion() {
    return null;
  },
  async guardarVersion() {
    throw new Error('El almacén de muestra es de solo lectura.');
  },
  async restaurar() {
    throw new Error('El almacén de muestra es de solo lectura.');
  },
};
