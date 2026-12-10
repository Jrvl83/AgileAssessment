// Selector de ciclo: fila desplazable de píldoras, el más reciente primero.
import type { CicloDoc } from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { Texto, useTema } from '../../ui';

interface Props {
  ciclos: CicloDoc[];
  seleccionado: string | null;
  onElegir: (id: string) => void;
}

export function SelectorCiclo({ ciclos, seleccionado, onElegir }: Props) {
  const { c } = useTema();
  if (ciclos.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.fila}>
      {[...ciclos].reverse().map((x) => {
        const activo = x.id === seleccionado;
        return (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            accessibilityLabel={x.nombre}
            accessibilityState={{ selected: activo }}
            onPress={() => onElegir(x.id)}
            style={({ pressed }) => [
              estilos.pildora,
              {
                backgroundColor: activo ? c.actionSoft : c.card,
                borderColor: activo ? c.onActionSoft : c.line,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Texto variante="secondary" color={activo ? c.onActionSoft : c.ink}>
              {x.nombre}
            </Texto>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  fila: { gap: space[1] ?? 8 },
  pildora: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space[3] ?? 16,
  },
});
