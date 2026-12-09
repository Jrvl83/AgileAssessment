export interface Pregunta {
  text: string;
  opts: string[];
  weight?: number;
}

export interface Seccion {
  id: string;
  tag: string;
  title: string;
  desc: string;
  role: string;
  questions: Pregunta[];
  altDesc?: string;
  altQuestions?: Pregunta[];
}

export interface Dimension {
  key: string;
  label: string;
  max: number;
  field: string;
  storeKey: string;
}

export interface Nivel {
  max: number;
  label: string;
  step: number;
  color: string;
  bg: string;
  desc: string;
}

export interface PatronCruzado {
  dims: string[];
  maxPct: number;
  label: string;
  color: string;
  text: string;
}

/** Claves `${secId}_${qi}` → 0..3 */
export type Respuestas = Record<string, number>;

export interface DimResultado {
  score: number;
  max: number;
  pct: number;
  name: string;
}

export type DimScores = Record<string, DimResultado>;

export interface ResultadoPuntaje {
  total: number;
  max: number;
  pct: number;
  dims: DimScores;
}

export interface OpcionesPuntaje {
  overrides?: Record<string, { disabled?: boolean } | undefined>;
  nonSoftware?: boolean;
}

export interface EntradaDocumento {
  teamId?: string;
  teamName?: string;
  wsId?: string;
  participant?: string;
  role?: string;
  ciclo?: string;
  teamAge?: string;
  teamSize?: string;
  dedicatedPO?: string;
  workMode?: string;
  teamTypeAnswer?: string;
  results: ResultadoPuntaje;
  levelLabel?: string;
  answers?: Respuestas;
  openTexts?: Record<string, string>;
  customAnswers?: Record<string, unknown>;
  fecha?: unknown;
  cicloId?: string;
  completionSeconds?: number | null;
  healthAnswers?: Record<string, number> | null;
}

/** Documento que se guarda en `respuestas` (campos score* dinámicos según DIMS[].storeKey). */
export interface DocumentoRespuesta {
  equipoId?: string;
  equipoNombre?: string;
  ownerId?: string;
  participante: string;
  rol?: string;
  ciclo?: string;
  tamanoEquipo: string;
  tiempoScrum: string;
  teamAge: string;
  teamSize: string;
  dedicatedPO: string;
  workMode: string;
  teamType: 'knowledge' | 'software';
  scoreTotalPct: number;
  nivel?: string;
  answers: Respuestas;
  comments: Record<string, string>;
  customAnswers: Record<string, unknown>;
  fecha?: unknown;
  cicloId?: string;
  completionSeconds?: number;
  flaggedFast?: true;
  teamHealthScore?: number;
  healthAnswers?: Record<string, number>;
  [scoreKey: string]: unknown;
}

export interface AceptacionLegal {
  version?: string;
}

export interface UsuarioDoc {
  aceptaciones?: {
    terminos?: AceptacionLegal;
    privacidad?: AceptacionLegal;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}
