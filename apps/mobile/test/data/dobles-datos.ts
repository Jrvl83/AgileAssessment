// Doble compartido del puerto de datos: guarda las suscripciones y registra las escrituras.
import type { DocLeido, Filtro, OpLote, PuertoDatos } from '../../src/data/datos';

export interface DobleDatos extends PuertoDatos {
  /** Emite documentos a todos los oyentes de la colección. */
  emitir(col: string, docs: DocLeido[]): void;
  /** Emite un error a todos los oyentes. */
  fallar(e: unknown): void;
  escrituras: { op: string; col: string; id?: string; datos?: unknown }[];
  /** Cantidad de suscripciones activas. */
  activas(): number;
}

/**
 * Con `iniciales`, cada suscripción recibe al instante los últimos documentos de su colección
 * (o [] si no hay), como la caché de Firestore; `emitir` los actualiza. Sin ellos, solo `emitir` entrega.
 */
export function dobleDatos(iniciales?: Record<string, DocLeido[]>): DobleDatos {
  const ultimos = iniciales ? { ...iniciales } : null;
  const oyentes = new Set<{ col: string; cb: (d: DocLeido[]) => void; error: (e: unknown) => void }>();
  const escrituras: DobleDatos['escrituras'] = [];
  let n = 0;
  return {
    escrituras,
    activas: () => oyentes.size,
    emitir(col, docs) {
      if (ultimos) ultimos[col] = docs;
      [...oyentes].filter((o) => o.col === col).forEach((o) => o.cb(docs));
    },
    fallar(e) {
      [...oyentes].forEach((o) => o.error(e));
    },
    escuchar(col: string, _filtros: Filtro[], cb, error) {
      const o = { col, cb, error };
      oyentes.add(o);
      if (ultimos) cb(ultimos[col] ?? []);
      return () => {
        oyentes.delete(o);
      };
    },
    escucharDoc(col, id, cb, error) {
      const o = {
        col,
        cb: (docs: DocLeido[]) => cb(docs.find((d) => d.id === id) ?? null),
        error,
      };
      oyentes.add(o);
      return () => {
        oyentes.delete(o);
      };
    },
    async crear(col, datos) {
      const id = `nuevo${++n}`;
      escrituras.push({ op: 'crear', col, id, datos });
      return id;
    },
    async actualizar(col, id, datos) {
      escrituras.push({ op: 'actualizar', col, id, datos });
    },
    async borrar(col, id) {
      escrituras.push({ op: 'borrar', col, id });
    },
    async lote(ops: OpLote[]) {
      for (const o of ops) escrituras.push({ op: 'lote-actualizar', col: o.col, id: o.id, datos: o.datos });
    },
    async llamar(nombre, datos) {
      escrituras.push({ op: 'llamar', col: nombre, datos });
      return {};
    },
    async leerDoc() {
      return null;
    },
  };
}
