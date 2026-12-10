import { levels } from '@agilelabs/tokens';
import { StyleSheet, View } from 'react-native';
import { useTema } from './tema';

interface Props {
  /** Paso del nivel: 1 = Inicial … 4 = Avanzado. */
  paso: 1 | 2 | 3 | 4;
  /** Nombre del nivel para lectores de pantalla (p. ej. "Maduro"). */
  nivel?: string;
}

// Medidor de nivel de 4 segmentos: llenos hasta el paso con la rampa de niveles del tema.
export function Medidor({ paso, nivel }: Props) {
  const { c, esquema } = useTema();
  const rampa = levels[esquema];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={nivel ? `Nivel ${nivel}, ${paso} de 4` : `Nivel ${paso} de 4`}
      style={estilos.fila}
    >
      {rampa.map((color, i) => {
        const lleno = i < paso;
        return (
          <View
            key={i}
            testID={lleno ? 'medidor-lleno' : 'medidor-vacio'}
            style={[estilos.segmento, { backgroundColor: lleno ? color : c.track }]}
          />
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', gap: 3 },
  segmento: { width: 18, height: 6, borderRadius: 3 },
});
