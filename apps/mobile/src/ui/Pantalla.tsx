import { space } from '@agilelabs/tokens';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from './Texto';
import { useTema } from './tema';

interface Props {
  titulo?: string;
  children: ReactNode;
  scroll?: boolean;
}

export function Pantalla({ titulo, children, scroll = true }: Props) {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const contenido = (
    <>
      {titulo ? (
        <Texto variante="title" style={estilos.titulo}>
          {titulo}
        </Texto>
      ) : null}
      {children}
    </>
  );
  const base = {
    paddingTop: insets.top + (space[3] ?? 16),
    paddingBottom: insets.bottom + (space[3] ?? 16),
    paddingHorizontal: space[3] ?? 16,
  };
  return (
    <View style={[estilos.raiz, { backgroundColor: c.paper }]}>
      {scroll ? (
        <ScrollView contentContainerStyle={[estilos.scroll, base]} keyboardShouldPersistTaps="handled">
          {contenido}
        </ScrollView>
      ) : (
        <View style={[estilos.fijo, base]}>{contenido}</View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  scroll: { flexGrow: 1, gap: space[3] ?? 16 },
  fijo: { flex: 1, gap: space[3] ?? 16 },
  titulo: { marginBottom: space[1] ?? 8 },
});
