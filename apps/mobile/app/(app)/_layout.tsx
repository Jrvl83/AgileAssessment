// Zona con sesión lista. La protección (redirigir si no hay sesión) la hace app/_layout.tsx.
import { Stack } from 'expo-router';
import { datos, DatosProvider } from '../../src/data';
import { useTema } from '../../src/ui';

export default function AppLayout() {
  const { c } = useTema();
  return (
    <DatosProvider datos={datos}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper } }} />
    </DatosProvider>
  );
}
