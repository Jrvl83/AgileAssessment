import { type } from '@agilelabs/tokens';
import { Text, type TextProps } from 'react-native';
import { useTema } from './tema';

export type VarianteTexto = keyof typeof type;

const FUENTE_TITULO = 'SpaceGrotesk_700Bold';
const FUENTE_TEXTO = 'Inter_400Regular';
const FUENTE_TEXTO_FUERTE = 'Inter_600SemiBold';

const fuentes: Record<VarianteTexto, string> = {
  display: FUENTE_TITULO,
  title: FUENTE_TITULO,
  subtitle: FUENTE_TITULO,
  body: FUENTE_TEXTO,
  secondary: FUENTE_TEXTO,
  label: FUENTE_TEXTO_FUERTE,
};

interface Props extends TextProps {
  variante?: VarianteTexto;
  tono?: 'primario' | 'secundario' | 'terciario';
  color?: string;
}

export function Texto({ variante = 'body', tono = 'primario', color, style, ...resto }: Props) {
  const { c } = useTema();
  const [size, lineHeight] = type[variante];
  const tonos = { primario: c.ink, secundario: c.ink2, terciario: c.ink3 };
  return (
    <Text
      accessibilityRole={
        variante === 'display' || variante === 'title' ? 'header' : undefined
      }
      style={[{ fontFamily: fuentes[variante], fontSize: size, lineHeight, color: color ?? tonos[tono] }, style]}
      {...resto}
    />
  );
}
