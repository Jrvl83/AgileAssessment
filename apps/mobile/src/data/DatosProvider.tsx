// Inyección de la capa de datos en las pantallas (como SesionProvider con `cuenta`): la app pasa
// las instancias reales y las pruebas, las creadas sobre un puerto doble.
import { createContext, useContext, type ReactNode } from 'react';
import { configEntorno } from '../config/env';
import { crearCiclos } from './ciclos';
import type { PuertoDatos } from './datos';
import { crearEnlaces } from './enlaces';
import { crearEquipos } from './equipos';
import { crearIA } from './ia';
import { crearRespuestas } from './respuestas';

export interface Datos {
  equipos: ReturnType<typeof crearEquipos>;
  ciclos: ReturnType<typeof crearCiclos>;
  respuestas: ReturnType<typeof crearRespuestas>;
  enlaces: ReturnType<typeof crearEnlaces>;
  ia: ReturnType<typeof crearIA>;
}

export function crearDatos(p: PuertoDatos, urlEncuesta: string = configEntorno().urlEncuesta): Datos {
  return {
    equipos: crearEquipos(p),
    ciclos: crearCiclos(p),
    respuestas: crearRespuestas(p),
    enlaces: crearEnlaces(p, urlEncuesta),
    ia: crearIA(p),
  };
}

const DatosContexto = createContext<Datos | null>(null);

export function DatosProvider({ datos, children }: { datos: Datos; children: ReactNode }) {
  return <DatosContexto.Provider value={datos}>{children}</DatosContexto.Provider>;
}

export function useDatos(): Datos {
  const d = useContext(DatosContexto);
  if (!d) throw new Error('useDatos requiere <DatosProvider>');
  return d;
}
