// Punto de entrada de la capa de datos: lo único que el resto de la app importa.
import { crearCuenta } from './cuenta';
import { puertoFirebase } from './puerto';

export const cuenta = crearCuenta(puertoFirebase);
export { MENSAJE_RECUPERACION, type Cuenta, type UsuarioAuth } from './cuenta';
export { aErrorApp, ErrorApp, MENSAJES, type CodigoError } from './errores';
export type { DatosSesion } from '@agilelabs/domain';
