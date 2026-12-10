// Utilidades de la vista Facilitar.
import { claveAnalisisIA } from '@agilelabs/domain';

export { claveAnalisisIA };

// Clave del documento analisis_ia para un equipo y el nombre de un ciclo (vacío = Todos).
export function claveAnalisisFacilitar(teamId, cicloNombre) {
  return claveAnalisisIA(teamId, cicloNombre || null);
}
