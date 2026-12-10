// Consentimiento de IA antes del primer análisis. El texto sale del dominio (el mismo que la web) y
// es el que se acepta con VERSION_CONSENTIMIENTO_IA; aceptar activa la IA de la organización.
import { CONSENTIMIENTO_IA, cierreConsentimientoIA } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { ScrollView, StyleSheet } from 'react-native';
import { Boton, Hoja, Texto } from '../../ui';

export const AVISO_ACTIVAR_IA = 'Al aceptar se activa el análisis con IA para tu organización.';

interface Props {
  visible: boolean;
  onAceptar: () => void;
  onCerrar: () => void;
}

export function HojaConsentimiento({ visible, onAceptar, onCerrar }: Props) {
  return (
    <Hoja visible={visible} titulo={CONSENTIMIENTO_IA.titulo} onCerrar={onCerrar}>
      <ScrollView style={estilos.texto} contentContainerStyle={estilos.contenido}>
        {CONSENTIMIENTO_IA.puntos.map((p) => (
          <Texto key={p.etiqueta} variante="secondary">
            <Texto variante="label">{`${p.etiqueta}:`}</Texto>
            {` ${p.texto}`}
          </Texto>
        ))}
        <Texto variante="secondary">{AVISO_ACTIVAR_IA}</Texto>
        <Texto variante="label" tono="terciario">
          {cierreConsentimientoIA()}
        </Texto>
      </ScrollView>
      <Boton titulo="Acepto y activar" onPress={onAceptar} />
      <Boton titulo="Ahora no" variante="secundario" onPress={onCerrar} />
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  texto: { maxHeight: 360 },
  contenido: { gap: space[1] ?? 8 },
});
