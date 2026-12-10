// Punto de entrada de la capa de datos: lo único que el resto de la app importa.
import { crearCuenta } from './cuenta';
import { puertoDatos } from './puertoDatos';
import { puertoFirebase } from './puerto';

export const cuenta = crearCuenta(puertoFirebase);
export { puertoDatos };
export { HORA_SERVIDOR, type DocLeido, type Filtro, type OpLote, type PuertoDatos } from './datos';
export { useEnVivo } from './vivo';
export { MENSAJE_RECUPERACION, type Cuenta, type UsuarioAuth } from './cuenta';
export { aErrorApp, ErrorApp, MENSAJES, type CodigoError } from './errores';
export type { DatosSesion } from '@agilelabs/domain';
