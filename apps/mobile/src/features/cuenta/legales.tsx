// Aceptación de términos y privacidad: casilla con links a las páginas legales de la web.
import * as Linking from 'expo-linking';
import { Casilla, Enlace } from '../../ui';

// Las páginas legales solo se publican en el hosting de producción de la web.
const HOST_LEGAL = 'https://agile-assessment-5a117.web.app';
export const URL_TERMINOS = `${HOST_LEGAL}/terminos`;
export const URL_PRIVACIDAD = `${HOST_LEGAL}/privacidad`;

function abrir(url: string) {
  Linking.openURL(url).catch(() => {});
}

export function AceptacionLegal({ marcada, onCambio }: { marcada: boolean; onCambio: (v: boolean) => void }) {
  return (
    <Casilla marcada={marcada} onCambio={onCambio} etiqueta="Acepto los Términos de uso y la Política de privacidad">
      Acepto los <Enlace titulo="Términos de uso" onPress={() => abrir(URL_TERMINOS)} /> y la{' '}
      <Enlace titulo="Política de privacidad" onPress={() => abrir(URL_PRIVACIDAD)} />.
    </Casilla>
  );
}
