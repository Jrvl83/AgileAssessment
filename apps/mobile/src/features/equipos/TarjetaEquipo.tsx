import type { EstadisticasEquipo } from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Equipo } from '../../data/equipos';
import { Medidor, Texto, useTema } from '../../ui';

interface Props {
  equipo: Equipo;
  /** Estadísticas del ciclo actual; null si el equipo no tiene respuestas en él. */
  stats: EstadisticasEquipo | null;
  archivado?: boolean;
  onAbrir: () => void;
  onQr?: () => void;
  onMenu: () => void;
}

// Tarjeta de un equipo: zona principal (abre el detalle, toque largo abre el menú) y, al lado,
// los botones de QR y de opciones (fuera de la zona principal para que el lector los alcance).
export function TarjetaEquipo({ equipo, stats, archivado = false, onAbrir, onQr, onMenu }: Props) {
  const { c } = useTema();
  const paso = stats ? (Math.min(4, Math.max(1, stats.level.step)) as 1 | 2 | 3 | 4) : null;
  const resumen = archivado ? 'archivado' : stats ? `${stats.avgTotal} %, ${stats.level.label}` : 'sin respuestas';
  return (
    <View testID={`equipo-${equipo.id}`} style={[estilos.tarjeta, { backgroundColor: c.card, borderColor: c.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${equipo.nombre}, ${resumen}`}
        accessibilityHint="Toque largo para ver opciones"
        onPress={onAbrir}
        onLongPress={onMenu}
        style={({ pressed }) => [estilos.principal, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={estilos.fila}>
          <Texto variante="subtitle" style={estilos.nombre} numberOfLines={2}>
            {equipo.nombre}
          </Texto>
          {stats && !archivado ? (
            <Texto variante="subtitle" style={estilos.numero}>{`${stats.avgTotal} %`}</Texto>
          ) : null}
        </View>
        {archivado ? null : stats && paso ? (
          <View style={estilos.nivel}>
            <Medidor paso={paso} nivel={stats.level.label} />
            <Texto variante="label">{stats.level.label}</Texto>
          </View>
        ) : (
          <Texto variante="label" tono="terciario">
            Sin respuestas
          </Texto>
        )}
        {equipo.category ? (
          <Texto variante="label" tono="terciario">
            {equipo.category}
          </Texto>
        ) : null}
      </Pressable>
      <View style={estilos.acciones}>
        {onQr ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`QR de ${equipo.nombre}`}
            onPress={onQr}
            style={({ pressed }) => [estilos.icono, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <Texto variante="label" color={c.ink}>
              QR
            </Texto>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Opciones de ${equipo.nombre}`}
          onPress={onMenu}
          style={({ pressed }) => [estilos.icono, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}
        >
          <Texto variante="subtitle" color={c.ink}>
            ⋯
          </Texto>
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space[3] ?? 16,
    gap: space[2] ?? 12,
  },
  principal: { flex: 1, gap: space[2] ?? 12, justifyContent: 'center' },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[1] ?? 8 },
  nombre: { flex: 1 },
  numero: { fontVariant: ['tabular-nums'] },
  nivel: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  acciones: { gap: space[1] ?? 8, justifyContent: 'center' },
  icono: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
