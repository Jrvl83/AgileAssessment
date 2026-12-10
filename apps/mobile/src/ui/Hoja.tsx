import { radius, space } from '@agilelabs/tokens';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from './Texto';
import { useTema } from './tema';

interface Props {
  visible: boolean;
  titulo: string;
  onCerrar: () => void;
  children: ReactNode;
}

// Hoja modal que sube desde abajo. Tocar el fondo o "atrás" (Android) la cierra.
export function Hoja({ visible, titulo, onCerrar, children }: Props) {
  const { c, esquema } = useTema();
  // Velo oscuro en ambos temas: la tinta en claro, el papel en oscuro.
  const velo = esquema === 'dark' ? c.paper : c.ink;
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={estilos.raiz}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onCerrar}
          style={[StyleSheet.absoluteFill, estilos.fondo, { backgroundColor: velo }]}
        />
        <View
          accessibilityViewIsModal
          style={[
            estilos.hoja,
            { backgroundColor: c.card, borderColor: c.line, paddingBottom: insets.bottom + (space[4] ?? 24) },
          ]}
        >
          <View style={[estilos.asa, { backgroundColor: c.line }]} />
          <Texto variante="subtitle" accessibilityRole="header">
            {titulo}
          </Texto>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, justifyContent: 'flex-end' },
  fondo: { opacity: 0.5 },
  hoja: {
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: 1,
    padding: space[3] ?? 16,
    gap: space[2] ?? 12,
  },
  asa: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
});
