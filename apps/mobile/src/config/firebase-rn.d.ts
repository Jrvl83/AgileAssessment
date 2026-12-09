// En React Native Metro resuelve `firebase/auth` con la condición "react-native", que sí exporta
// getReactNativePersistence; los tipos públicos no lo declaran.
import type { Persistence } from 'firebase/auth';

declare module 'firebase/auth' {
  interface AlmacenamientoReactNative {
    setItem(key: string, value: string): Promise<void>;
    getItem(key: string): Promise<string | null>;
    removeItem(key: string): Promise<void>;
  }
  export function getReactNativePersistence(storage: AlmacenamientoReactNative): Persistence;
}
