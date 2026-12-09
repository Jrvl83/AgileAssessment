import { DIAS_GRACIA, EMAIL_SOPORTE } from '@agilelabs/domain';
import { useState } from 'react';
import { aErrorApp } from '../../../data/errores';
import { Aviso, Boton, Campo, Tarjeta, Texto } from '../../../ui';
import { useSesion } from '../SesionProvider';

// Mismos ítems que src/components/EliminarCuentaView.vue de la web.
const SE_BORRA = [
  'tu cuenta y tu organización',
  'tus equipos y sus ciclos',
  'las respuestas y comentarios',
  'los planes de acción',
  'los análisis de IA',
  'las fichas públicas y los reportes compartidos',
  'tu configuración',
];

export const AVISO_ELIMINACION = `Tu cuenta se borrará en ${DIAS_GRACIA} días. Para recuperarla escribe a ${EMAIL_SOPORTE}.`;

export default function EliminarCuenta() {
  const { cuenta, cerrarSesion } = useSesion();
  const [password, setPassword] = useState('');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  const puede = password.length > 0 && texto === 'ELIMINAR' && !enviando;

  async function confirmar() {
    if (!puede) return;
    setError(undefined);
    setEnviando(true);
    try {
      // Reautentica, pide la eliminación y cierra la sesión.
      await cuenta.solicitarEliminacion(password);
      // La sesión ya está cerrada: esto deja el aviso para el login.
      await cerrarSesion(AVISO_ELIMINACION).catch(() => {});
    } catch (e) {
      const err = aErrorApp(e);
      setError(err.codigo === 'credenciales' ? 'Contraseña incorrecta' : err.mensaje);
      setEnviando(false);
    }
  }

  return (
    <Tarjeta>
      <Texto variante="subtitle">Eliminar mi cuenta</Texto>
      <Texto>Se borrará todo lo siguiente:</Texto>
      {SE_BORRA.map((t) => (
        <Texto key={t} variante="secondary">{`• ${t}`}</Texto>
      ))}
      <Texto variante="secondary">
        {`Tienes ${DIAS_GRACIA} días para recuperar la cuenta escribiendo a ${EMAIL_SOPORTE}; pasado ese plazo se borra todo de forma definitiva.`}
      </Texto>
      <Campo etiqueta="Contraseña" valor={password} onCambio={setPassword} tipo="password" autoComplete="current-password" />
      <Campo etiqueta="Escribe ELIMINAR para confirmar" valor={texto} onCambio={setTexto} />
      {error ? (
        <Aviso tipo="error">
          <Texto>{error}</Texto>
        </Aviso>
      ) : null}
      <Boton titulo="Eliminar mi cuenta" variante="peligro" onPress={() => void confirmar()} cargando={enviando} deshabilitado={!puede} />
    </Tarjeta>
  );
}
