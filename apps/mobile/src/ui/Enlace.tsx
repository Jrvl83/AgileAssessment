import { StyleSheet } from 'react-native';
import { Texto, type VarianteTexto } from './Texto';
import { useTema } from './tema';

interface Props {
  titulo: string;
  onPress: () => void;
  variante?: VarianteTexto;
}

// Enlace de texto. Puede ir suelto o dentro de otro <Texto>.
export function Enlace({ titulo, onPress, variante = 'secondary' }: Props) {
  const { c } = useTema();
  return (
    <Texto
      variante={variante}
      color={c.action}
      accessibilityRole="link"
      accessibilityLabel={titulo}
      onPress={onPress}
      suppressHighlighting
      style={estilos.enlace}
    >
      {titulo}
    </Texto>
  );
}

const estilos = StyleSheet.create({
  enlace: { textDecorationLine: 'underline' },
});
