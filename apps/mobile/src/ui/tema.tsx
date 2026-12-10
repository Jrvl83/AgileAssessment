import AsyncStorage from '@react-native-async-storage/async-storage';
import { color, type PaletaColor, type Tema } from '@agilelabs/tokens';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export type ModoTema = Tema | 'system';

export interface ValorTema {
  modo: ModoTema;
  esquema: Tema;
  c: PaletaColor;
  setModo: (m: ModoTema) => void;
}

/** Misma clave y valores que la web (assets/theme). */
export const CLAVE_TEMA = 'al-theme';

const esModo = (v: unknown): v is ModoTema => v === 'light' || v === 'dark' || v === 'system';

const TemaContexto = createContext<ValorTema | null>(null);

export function TemaProvider({ children }: { children: ReactNode }) {
  const dispositivo = useColorScheme();
  const [modo, setModoEstado] = useState<ModoTema>('system');

  useEffect(() => {
    let vigente = true;
    AsyncStorage.getItem(CLAVE_TEMA)
      .then((guardado) => {
        if (vigente && esModo(guardado)) setModoEstado(guardado);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, []);

  const setModo = useCallback((m: ModoTema) => {
    setModoEstado(m);
    AsyncStorage.setItem(CLAVE_TEMA, m).catch(() => {});
  }, []);

  const esquema: Tema = modo === 'system' ? (dispositivo === 'dark' ? 'dark' : 'light') : modo;
  const valor = useMemo<ValorTema>(
    () => ({ modo, esquema, c: color[esquema], setModo }),
    [modo, esquema, setModo],
  );

  return <TemaContexto.Provider value={valor}>{children}</TemaContexto.Provider>;
}

export function useTema(): ValorTema {
  const v = useContext(TemaContexto);
  if (!v) throw new Error('useTema requiere <TemaProvider>');
  return v;
}

/**
 * Fija el esquema de una zona (p. ej. la tarjeta oscura de IA) sin tocar la preferencia del usuario:
 * los componentes del kit dentro usan la paleta de `esquema`.
 */
export function TemaFijo({ esquema, children }: { esquema: Tema; children: ReactNode }) {
  const padre = useTema();
  const valor = useMemo<ValorTema>(() => ({ ...padre, esquema, c: color[esquema] }), [padre, esquema]);
  return <TemaContexto.Provider value={valor}>{children}</TemaContexto.Provider>;
}
