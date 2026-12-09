import { radius, space } from '@agilelabs/tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from './tema';

export type TipoAviso = 'info' | 'error' | 'exito';

export function Aviso({ tipo, children }: { tipo: TipoAviso; children: ReactNode }) {
  const { c } = useTema();
  const paleta = {
    info: { fondo: c.track, borde: c.line },
    error: { fondo: c.actionSoft, borde: c.onActionSoft },
    exito: { fondo: c.dataSoft, borde: c.dataStrong },
  }[tipo];
  return (
    <View
      accessible
      accessibilityRole={tipo === 'error' ? 'alert' : undefined}
      style={[estilos.base, { backgroundColor: paleta.fondo, borderColor: paleta.borde }]}
    >
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  base: { borderRadius: radius.control, borderWidth: 1, padding: space[2] ?? 12, gap: space[0] ?? 4 },
});
