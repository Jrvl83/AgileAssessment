// Hook genérico para datos en vivo: se suscribe a una fuente y expone datos/cargando/error.
import { useEffect, useState } from 'react';
import { aErrorApp, ErrorApp } from './errores';

export type Suscribir<T> = (cb: (v: T) => void, err: (e: ErrorApp) => void) => () => void;

export interface EstadoVivo<T> {
  datos: T | undefined;
  cargando: boolean;
  error: ErrorApp | null;
}

/** `suscribir === null` significa sin suscripción (p. ej. aún sin orgId). */
export function useEnVivo<T>(suscribir: Suscribir<T> | null, deps: unknown[]): EstadoVivo<T> {
  const [estado, setEstado] = useState<EstadoVivo<T>>({ datos: undefined, cargando: suscribir !== null, error: null });

  useEffect(() => {
    if (!suscribir) {
      setEstado({ datos: undefined, cargando: false, error: null });
      return;
    }
    setEstado({ datos: undefined, cargando: true, error: null });
    let activo = true;
    const cancelar = suscribir(
      (v) => {
        if (activo) setEstado({ datos: v, cargando: false, error: null });
      },
      (e) => {
        if (activo) setEstado({ datos: undefined, cargando: false, error: aErrorApp(e) });
      },
    );
    return () => {
      activo = false;
      cancelar();
    };
  }, deps);

  return estado;
}
