// Consentimiento para enviar los comentarios del equipo a Claude antes del primer análisis.
import { VERSION_CONSENTIMIENTO_IA } from '@agilelabs/domain';
import { Boton, Hoja, Texto } from '../../ui';

export const TEXTO_CONSENTIMIENTO_IA =
  'Para generar el análisis enviamos los comentarios del equipo, sin nombres, a Claude (Anthropic). Solo se envían cuando tú lo pides.';

interface Props {
  visible: boolean;
  onAceptar: () => void;
  onCerrar: () => void;
}

export function HojaConsentimiento({ visible, onAceptar, onCerrar }: Props) {
  return (
    <Hoja visible={visible} titulo="Antes de usar la IA" onCerrar={onCerrar}>
      <Texto>{TEXTO_CONSENTIMIENTO_IA}</Texto>
      <Texto variante="label" tono="terciario">{`Versión ${VERSION_CONSENTIMIENTO_IA}`}</Texto>
      <Boton titulo="Aceptar y continuar" onPress={onAceptar} />
      <Boton titulo="Ahora no" variante="secundario" onPress={onCerrar} />
    </Hoja>
  );
}
