// Pestaña Resultados del detalle del equipo: números del ciclo elegido, en vivo.
import { cicloObjetivo, DIMS, type CicloDoc, type RespuestaCiclo } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Aviso, Boton, Medidor, Tarjeta, Texto, useTema } from '../../ui';
import { TarjetaIA } from '../ia/TarjetaIA';
import { Alertas } from './Alertas';
import { BarrasDimensiones } from './BarrasDimensiones';
import { Comentarios } from './Comentarios';
import { Radar } from './Radar';
import { SelectorCiclo } from './SelectorCiclo';
import { useResultadosEquipo } from './useResultadosEquipo';

interface Props {
  equipoId: string;
  /** Ciclos de la org, ordenados (ordenarCiclos). */
  ciclos: CicloDoc[];
  onVerQr: () => void;
}

export const conteoRespuestas = (n: number) => (n === 1 ? '1 respuesta' : `${n} respuestas`);

export function Resultados({ equipoId, ciclos, onVerQr }: Props) {
  const { c } = useTema();
  const [elegido, setElegido] = useState<string | null>(null);
  const ciclo = useMemo(
    () => ciclos.find((x) => x.id === elegido) ?? cicloObjetivo(ciclos),
    [ciclos, elegido],
  );
  const { stats, brechas, polarizadas, comentarios, respuestas, cargando, error } = useResultadosEquipo(
    equipoId,
    ciclo,
  );

  if (!ciclo) {
    return (
      <Tarjeta>
        <Texto variante="subtitle">Todavía no tienes ciclos</Texto>
        <Texto variante="secondary" tono="secundario">
          Abre un ciclo para que el equipo responda la encuesta.
        </Texto>
      </Tarjeta>
    );
  }

  const paso = stats ? (Math.min(4, Math.max(1, stats.level.step)) as 1 | 2 | 3 | 4) : null;

  return (
    <View style={estilos.columna}>
      <SelectorCiclo ciclos={ciclos} seleccionado={ciclo.id} onElegir={setElegido} />
      {error ? (
        <Aviso tipo="error">
          <Texto>{error.mensaje}</Texto>
        </Aviso>
      ) : null}
      {cargando ? (
        <ActivityIndicator accessibilityLabel="Cargando resultados" color={c.action} />
      ) : error ? null : (
        <>
          <Texto variante="secondary" tono="secundario">
            {`${ciclo.nombre} · ${conteoRespuestas(respuestas.length)}`}
          </Texto>
          {!stats || !paso ? (
            <Tarjeta>
              <Texto variante="subtitle">Aún no hay respuestas en este ciclo</Texto>
              <Texto variante="secondary" tono="secundario">
                Comparte el QR para que el equipo responda la encuesta.
              </Texto>
              <Boton titulo="Ver QR" onPress={onVerQr} />
            </Tarjeta>
          ) : (
            <>
              <View style={estilos.resumen}>
                <Texto variante="display">{`${stats.avgTotal} %`}</Texto>
                <View style={estilos.nivel}>
                  <Medidor paso={paso} nivel={stats.level.label} />
                  <Texto variante="label">{stats.level.label}</Texto>
                </View>
              </View>

              <Tarjeta>
                <Texto variante="subtitle">Seis dimensiones</Texto>
                <Radar
                  valores={DIMS.map((d) => stats.avgDims[d.key]?.pct ?? 0)}
                  etiquetas={DIMS.map((d) => d.label)}
                />
              </Tarjeta>

              <BarrasDimensiones avgDims={stats.avgDims} />

              <PorRol porRol={stats.porRol} />

              <Alertas brechas={brechas} polarizadas={polarizadas} />

              <Comentarios grupos={comentarios} />

              <TarjetaIA
                teamId={equipoId}
                ciclo={ciclo}
                respuestas={respuestas as RespuestaCiclo[]}
                cargando={cargando}
              />
            </>
          )}
        </>
      )}
    </View>
  );
}

function PorRol({ porRol }: { porRol: Record<string, number> }) {
  const filas = Object.entries(porRol).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
  if (!filas.length) return null;
  return (
    <Tarjeta>
      <Texto variante="subtitle">Respuestas por rol</Texto>
      {filas.map(([rol, n]) => (
        <View key={rol} accessible accessibilityLabel={`${rol}: ${n}`} style={estilos.filaRol}>
          <Texto variante="secondary" style={estilos.rol}>
            {rol}
          </Texto>
          <Texto variante="secondary">{String(n)}</Texto>
        </View>
      ))}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: space[3] ?? 16 },
  resumen: { gap: space[1] ?? 8 },
  nivel: { flexDirection: 'row', alignItems: 'center', gap: space[1] ?? 8 },
  filaRol: { flexDirection: 'row', justifyContent: 'space-between', gap: space[1] ?? 8 },
  rol: { flexShrink: 1 },
});
