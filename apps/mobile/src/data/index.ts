// Punto de entrada de la capa de datos: lo único que el resto de la app importa.
import { crearCuenta } from './cuenta';
import { puertoDatos } from './puertoDatos';
import { puertoFirebase } from './puerto';
import { crearCiclos } from './ciclos';
import { configEntorno } from '../config/env';
import { crearEnlaces } from './enlaces';
import { crearEquipos } from './equipos';
import { crearIA } from './ia';
import { crearRespuestas } from './respuestas';

export const cuenta = crearCuenta(puertoFirebase);
export { puertoDatos };
export const equipos = crearEquipos(puertoDatos);
export const ciclos = crearCiclos(puertoDatos);
export const respuestas = crearRespuestas(puertoDatos);
export const enlaces = crearEnlaces(puertoDatos, configEntorno().urlEncuesta);
export const ia = crearIA(puertoDatos);
export const datos = { equipos, ciclos, respuestas, enlaces, ia };
export { crearDatos, DatosProvider, useDatos, type Datos } from './DatosProvider';
export { sugerirNombreCiclo } from './ciclos';
export type { Categoria, Equipo } from './equipos';
export type { Respuesta } from './respuestas';
export type { AnalisisIA, FocoSesion } from './ia';
export { BORRAR_CAMPO, HORA_SERVIDOR, type DocLeido, type Filtro, type OpLote, type PuertoDatos } from './datos';
export { useEnVivo } from './vivo';
export { MENSAJE_RECUPERACION, type Cuenta, type UsuarioAuth } from './cuenta';
export { aErrorApp, ErrorApp, MENSAJES, traducirDatos, type CodigoError } from './errores';
export type { DatosSesion } from '@agilelabs/domain';
