// Barra por dimensión con su porcentaje y nivel.
import { DIMS, getLevel, type EstadisticasEquipo } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { StyleSheet, View } from 'react-native';
import { Tarjeta, Texto, useTema } from '../../ui';

export function BarrasDimensiones({ avgDims }: { avgDims: EstadisticasEquipo['avgDims'] }) {
  const { c } = useTema();
  return (
    <Tarjeta style={estilos.tarjeta}>
      {DIMS.map((d) => {
        const pct = avgDims[d.key]?.pct ?? 0;
        const nivel = getLevel(pct).label;
        return (
          <View key={d.key} accessible accessibilityLabel={`${d.label}: ${pct} %, ${nivel}`} style={estilos.fila}>
            <View style={estilos.cabecera}>
              <Texto variante="secondary" style={estilos.nombre}>
                {d.label}
              </Texto>
              <Texto variante="secondary" tono="secundario">{`${pct} % · ${nivel}`}</Texto>
            </View>
            <View style={[estilos.pista, { backgroundColor: c.track }]}>
              <View
                style={[estilos.pista, { width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: c.dataLine }]}
              />
            </View>
          </View>
        );
      })}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: space[2] ?? 12 },
  fila: { gap: 6 },
  cabecera: { flexDirection: 'row', justifyContent: 'space-between', gap: space[1] ?? 8 },
  nombre: { flexShrink: 1 },
  pista: { height: 8, borderRadius: 4 },
});
