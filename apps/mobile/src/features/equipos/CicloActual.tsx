import type { CicloDoc } from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { StyleSheet, View } from 'react-native';
import { Boton, Tarjeta, Texto, useTema } from '../../ui';

interface Props {
  /** Ciclo objetivo (el abierto o, si no hay, el último); null si no hay ciclos. */
  ciclo: CicloDoc | null;
  /** Respuestas del ciclo en toda la organización. */
  respuestas: number;
  onNuevo: () => void;
  onCerrar: () => void;
}

export function CicloActual({ ciclo, respuestas, onNuevo, onCerrar }: Props) {
  const { c } = useTema();

  if (!ciclo) {
    return (
      <Tarjeta testID="ciclo-actual">
        <Texto variante="subtitle">Todavía no tienes ciclos</Texto>
        <Texto variante="secondary" tono="secundario">
          Abre un ciclo para que tus equipos respondan la encuesta.
        </Texto>
        <Boton titulo="Nuevo ciclo" onPress={onNuevo} />
      </Tarjeta>
    );
  }

  const abierto = ciclo.activo;
  const conteo = respuestas === 1 ? '1 respuesta en este ciclo' : `${respuestas} respuestas en este ciclo`;
  return (
    <Tarjeta
      testID="ciclo-actual"
      style={abierto ? { backgroundColor: c.actionSoft, borderColor: c.actionSoft } : undefined}
    >
      <Texto variante="label" color={abierto ? c.onActionSoft : c.ink2} style={estilos.rotulo}>
        Ciclo actual
      </Texto>
      <View style={estilos.fila}>
        <Texto variante="subtitle" style={estilos.nombre}>
          {ciclo.nombre}
        </Texto>
        <View style={[estilos.estado, { backgroundColor: abierto ? c.card : c.track }]}>
          <Texto variante="label" color={abierto ? c.onActionSoft : c.ink2}>
            {abierto ? 'Abierto' : 'Cerrado'}
          </Texto>
        </View>
      </View>
      <Texto variante="secondary">{conteo}</Texto>
      {abierto ? null : (
        <Texto variante="secondary" tono="secundario">
          No hay ciclo abierto.
        </Texto>
      )}
      <View style={estilos.botones}>
        <Boton titulo="Nuevo ciclo" onPress={onNuevo} variante={abierto ? 'secundario' : 'primario'} />
        {abierto ? <Boton titulo="Cerrar ciclo" variante="secundario" onPress={onCerrar} /> : null}
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  rotulo: { textTransform: 'uppercase', letterSpacing: 0.8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: space[1] ?? 8 },
  nombre: { flexShrink: 1 },
  estado: { borderRadius: radius.pill, paddingHorizontal: space[1] ?? 8, paddingVertical: 2 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] ?? 8, marginTop: space[0] ?? 4 },
});
