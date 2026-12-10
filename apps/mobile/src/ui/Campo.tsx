import { radius, space } from '@agilelabs/tokens';
import { StyleSheet, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { Texto } from './Texto';
import { useTema } from './tema';

export type TipoCampo = 'texto' | 'email' | 'password';

interface Props {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  tipo?: TipoCampo;
  error?: string;
  autoComplete?: TextInputProps['autoComplete'];
  placeholder?: string;
}

export function Campo({ etiqueta, valor, onCambio, tipo = 'texto', error, autoComplete, placeholder }: Props) {
  const { c } = useTema();
  const extra: Partial<TextInputProps> =
    tipo === 'email'
      ? { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false }
      : tipo === 'password'
        ? { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false }
        : {};
  return (
    <View style={estilos.grupo}>
      <Texto variante="label" tono="secundario">
        {etiqueta}
      </Texto>
      <TextInput
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={onCambio}
        autoComplete={autoComplete}
        placeholder={placeholder}
        placeholderTextColor={c.ink3}
        style={[
          estilos.input,
          { color: c.ink, backgroundColor: c.card, borderColor: error ? c.onActionSoft : c.line },
        ]}
        {...extra}
      />
      {error ? (
        <Texto variante="label" color={c.onActionSoft} accessibilityRole="alert">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: space[0] ?? 4 },
  input: {
    minHeight: 44,
    paddingHorizontal: space[2] ?? 12,
    borderRadius: radius.control,
    borderWidth: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 17,
  },
});
