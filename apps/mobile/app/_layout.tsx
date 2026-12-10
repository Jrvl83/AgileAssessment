import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { cuenta } from '../src/data';
import { NavegacionProtegida } from '../src/features/cuenta/NavegacionProtegida';
import { SesionProvider } from '../src/features/cuenta/SesionProvider';
import { TemaProvider } from '../src/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});
// Vertical en toda la app; Facilitar desbloquea el giro mientras está abierta. En web no aplica.
if (Platform.OS !== 'web') {
  ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
}

export default function RootLayout() {
  const [fuentesListas, errorFuentes] = useFonts({ Inter_400Regular, Inter_600SemiBold, SpaceGrotesk_700Bold });
  const lista = fuentesListas || errorFuentes !== null;

  useEffect(() => {
    if (lista) SplashScreen.hideAsync().catch(() => {});
  }, [lista]);

  if (!lista) return null;
  return (
    <SafeAreaProvider>
      <TemaProvider>
        {/* Redirección según la sesión: anonimo → login, registro a medias, legales, verificación o inicio. */}
        <SesionProvider cuenta={cuenta}>
          <NavegacionProtegida />
        </SesionProvider>
      </TemaProvider>
    </SafeAreaProvider>
  );
}
