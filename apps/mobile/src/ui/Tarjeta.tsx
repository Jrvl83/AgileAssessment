import { radius, space } from '@agilelabs/tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ViewProps } from 'react-native';
import { useTema } from './tema';

export function Tarjeta({ children, style, ...resto }: ViewProps & { children: ReactNode }) {
  const { c } = useTema();
  return (
    <View style={[estilos.base, { backgroundColor: c.card, borderColor: c.line }, style]} {...resto}>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  base: { borderRadius: radius.card, borderWidth: 1, padding: space[3] ?? 16, gap: space[1] ?? 8 },
});
