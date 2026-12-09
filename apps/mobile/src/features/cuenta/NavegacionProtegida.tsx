// Navegador raíz con la redirección según el estado de sesión. Lo usa solo app/_layout.tsx
// (las pruebas lo montan con una capa de datos doble). Las pantallas no redirigen por su cuenta.
import { Stack, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Aviso, Boton, Pantalla, Texto, useTema } from '../../ui';
import { useSesion, type EstadoApp } from './SesionProvider';

// Ruta a la que lleva cada estado y si la ruta actual ya es válida para él.
// 'cargando', 'error' y 'suspendida' (transitorio: se cierra la sesión) no navegan.
function destino(estado: EstadoApp, segmentos: string[]): Href | null {
  const grupo = segmentos[0];
  const pagina = segmentos[1];
  switch (estado) {
    case 'anonimo':
      return grupo === '(auth)' ? null : '/login';
    case 'registroIncompleto':
      return grupo === '(cuenta)' && pagina === 'completar-registro' ? null : '/completar-registro';
    case 'legalesPendientes':
      return grupo === '(cuenta)' && pagina === 'legales' ? null : '/legales';
    case 'sinVerificar':
      return grupo === '(cuenta)' && pagina === 'verificacion' ? null : '/verificacion';
    case 'lista':
      return grupo === '(app)' ? null : '/';
    default:
      return null;
  }
}

function Cargando() {
  const { c } = useTema();
  return (
    <View
      style={[StyleSheet.absoluteFill, estilos.centro, { backgroundColor: c.paper }]}
      accessibilityLabel="Cargando"
      accessibilityRole="progressbar"
    >
      <ActivityIndicator color={c.action} size="large" />
    </View>
  );
}

function ErrorCarga() {
  const { error, reintentar, cerrarSesion } = useSesion();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pantalla titulo="No pudimos cargar tu sesión">
        <Aviso tipo="error">
          <Texto>{error?.mensaje}</Texto>
        </Aviso>
        <Boton titulo="Reintentar" onPress={reintentar} />
        <Boton titulo="Cerrar sesión" variante="secundario" onPress={() => void cerrarSesion().catch(() => {})} />
      </Pantalla>
    </View>
  );
}

export function NavegacionProtegida() {
  const { esquema, c } = useTema();
  const { estado } = useSesion();
  const segmentos = useSegments() as string[];
  const router = useRouter();
  const ruta = destino(estado, segmentos);

  useEffect(() => {
    if (ruta) router.replace(ruta);
  }, [ruta, router]);

  // El navegador se monta siempre (expo-router exige que exista antes de navegar); mientras se
  // carga, hay un error o falta redirigir, una capa lo cubre para no mostrar una pantalla ajena.
  const cubrir = estado === 'cargando' || estado === 'suspendida' || ruta !== null;
  return (
    <>
      <StatusBar style={esquema === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper } }} />
      {estado === 'error' ? <ErrorCarga /> : cubrir ? <Cargando /> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
});
