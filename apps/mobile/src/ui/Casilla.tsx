import { radius, space } from '@agilelabs/tokens';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Texto } from './Texto';
import { useTema } from './tema';

interface Props {
  marcada: boolean;
  onCambio: (v: boolean) => void;
  /** Nombre accesible de la casilla (texto plano). */
  etiqueta: string;
  /** Texto visible junto a la casilla; puede incluir <Enlace>. Por defecto, la etiqueta. */
  children?: ReactNode;
}

export function Casilla({ marcada, onCambio, etiqueta, children }: Props) {
  const { c } = useTema();
  return (
    <View style={estilos.fila}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={etiqueta}
        accessibilityState={{ checked: marcada }}
        onPress={() => onCambio(!marcada)}
        hitSlop={10}
        style={estilos.toque}
      >
        <View
          style={[
            estilos.caja,
            { borderColor: marcada ? c.action : c.ink3, backgroundColor: marcada ? c.action : c.card },
          ]}
        >
          {marcada ? (
            <Texto variante="label" color={c.onAction}>
              ✓
            </Texto>
          ) : null}
        </View>
      </Pressable>
      <Texto variante="secondary" style={estilos.texto}>
        {children ?? etiqueta}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: space[1] ?? 8 },
  toque: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  caja: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { flex: 1 },
});
