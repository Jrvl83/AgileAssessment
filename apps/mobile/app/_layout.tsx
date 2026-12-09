import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TemaProvider, useTema } from '../src/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Navegacion() {
  const { esquema, c } = useTema();
  return (
    <>
      <StatusBar style={esquema === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper } }} />
    </>
  );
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
        <Navegacion />
      </TemaProvider>
    </SafeAreaProvider>
  );
}
