import { radius } from '@agilelabs/tokens';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Texto } from './Texto';
import { useTema } from './tema';

export type VarianteBoton = 'primario' | 'secundario' | 'peligro';

interface Props {
  titulo: string;
  onPress: () => void;
  variante?: VarianteBoton;
  cargando?: boolean;
  deshabilitado?: boolean;
}

export function Boton({ titulo, onPress, variante = 'primario', cargando = false, deshabilitado = false }: Props) {
  const { c } = useTema();
  const inactivo = deshabilitado || cargando;
  const paleta = {
    primario: { fondo: c.action, texto: c.onAction, borde: c.action },
    secundario: { fondo: 'transparent', texto: c.ink, borde: c.line },
    peligro: { fondo: c.actionSoft, texto: c.onActionSoft, borde: c.onActionSoft },
  }[variante];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.base,
        { backgroundColor: paleta.fondo, borderColor: paleta.borde, opacity: inactivo ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {cargando ? (
        <ActivityIndicator testID="boton-cargando" color={paleta.texto} />
      ) : (
        <Texto variante="body" color={paleta.texto} style={estilos.texto}>
          {titulo}
        </Texto>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { fontFamily: 'Inter_600SemiBold' },
});
