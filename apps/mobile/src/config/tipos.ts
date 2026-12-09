// Contrato común de firebase.ts (web) y firebase.native.ts (Android/iOS): si divergen, falla el typecheck.
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { Functions } from 'firebase/functions';

export interface ServiciosFirebase {
  auth: Auth;
  db: Firestore;
  fns: Functions;
}

export type ObtenerFirebase = () => ServiciosFirebase;

// Región de las Cloud Functions (Gen1).
export const REGION_FUNCIONES = 'us-central1';

// Error de configuración del entorno: la capa de datos lo propaga sin traducirlo.
export class ErrorConfiguracion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorConfiguracion';
  }
}
