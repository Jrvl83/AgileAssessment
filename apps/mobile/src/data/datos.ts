// Contrato del puerto de datos (Firestore + callables). Sin SDK: la lógica y los hooks dependen
// de esta interfaz, y las pruebas la sustituyen por un doble.

export type Filtro = [campo: string, op: '==', valor: unknown];

/** Valor centinela: el puerto real lo traduce a serverTimestamp() al escribir. */
export const HORA_SERVIDOR: unique symbol = Symbol('HORA_SERVIDOR');

/** Valor centinela: el puerto real lo traduce a deleteField() al actualizar. */
export const BORRAR_CAMPO: unique symbol = Symbol('BORRAR_CAMPO');

export interface DocLeido {
  id: string;
  /** Los Timestamp de primer nivel llegan convertidos a milisegundos. */
  datos: Record<string, unknown>;
}

export type OpLote = { tipo: 'actualizar'; col: string; id: string; datos: Record<string, unknown> };

export interface PuertoDatos {
  escuchar(
    col: string,
    filtros: Filtro[],
    cb: (docs: DocLeido[]) => void,
    error: (e: unknown) => void,
  ): () => void;
  escucharDoc(
    col: string,
    id: string,
    cb: (d: DocLeido | null) => void,
    error: (e: unknown) => void,
  ): () => void;
  crear(col: string, datos: Record<string, unknown>): Promise<string>;
  actualizar(col: string, id: string, cambios: Record<string, unknown>): Promise<void>;
  borrar(col: string, id: string): Promise<void>;
  lote(ops: OpLote[]): Promise<void>;
  llamar(nombre: string, datos?: unknown): Promise<unknown>;
  leerDoc(col: string, id: string): Promise<DocLeido | null>;
}
