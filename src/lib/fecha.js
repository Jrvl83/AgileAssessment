// Fecha dd/mm/aaaa en es-PE a partir de milisegundos.
export function fechaPE(ms) {
  return new Date(ms).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
