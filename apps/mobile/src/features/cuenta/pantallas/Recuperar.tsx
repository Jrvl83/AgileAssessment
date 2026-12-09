import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Aviso, Boton, Campo, Pantalla, Tarjeta, Texto } from '../../../ui';
import { useSesion } from '../SesionProvider';

export default function Recuperar() {
  const { cuenta } = useSesion();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [mensaje, setMensaje] = useState<string>();
  const [cargando, setCargando] = useState(false);

  async function enviar() {
    setCargando(true);
    try {
      // Siempre responde con un mensaje neutro (no revela si el email existe).
      setMensaje(await cuenta.recuperarContrasena(email));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Pantalla titulo="Recuperar contraseña">
      <Texto tono="secundario">Te enviaremos un enlace para crear una contraseña nueva.</Texto>
      <Tarjeta>
        <Campo etiqueta="Email" valor={email} onCambio={setEmail} tipo="email" autoComplete="email" />
        <Boton titulo="Enviar enlace" onPress={() => void enviar()} cargando={cargando} deshabilitado={!email.trim()} />
      </Tarjeta>
      {mensaje ? (
        <Aviso tipo="info">
          <Texto>{mensaje}</Texto>
        </Aviso>
      ) : null}
      <Boton titulo="Volver a iniciar sesión" variante="secundario" onPress={() => router.replace('/login')} />
    </Pantalla>
  );
}
