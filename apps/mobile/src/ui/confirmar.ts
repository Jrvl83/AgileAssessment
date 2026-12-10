import { Alert, Platform } from 'react-native';

interface Opciones {
  /** Acción irreversible: el botón de aceptar se muestra como destructivo. */
  destructivo?: boolean;
  /** Texto del botón de aceptar (por defecto "Eliminar" si es destructivo, si no "Aceptar"). */
  aceptar?: string;
}

/** Confirmación nativa (Alert) o del navegador (window.confirm). Resuelve true si se acepta. */
export function confirmar(
  titulo: string,
  mensaje: string,
  { destructivo = false, aceptar }: Opciones = {},
): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${titulo}\n\n${mensaje}`));
  return new Promise((resolver) => {
    Alert.alert(
      titulo,
      mensaje,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolver(false) },
        {
          text: aceptar ?? (destructivo ? 'Eliminar' : 'Aceptar'),
          style: destructivo ? 'destructive' : 'default',
          onPress: () => resolver(true),
        },
      ],
      // Android: tocar fuera del diálogo equivale a cancelar.
      { cancelable: true, onDismiss: () => resolver(false) },
    );
  });
}
