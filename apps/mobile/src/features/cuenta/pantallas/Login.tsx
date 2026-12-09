import { BRAND_NAME } from '@agilelabs/tokens';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { aErrorApp } from '../../../data/errores';
import { Aviso, Boton, Campo, Pantalla, Tarjeta, Texto } from '../../../ui';
import { useSesion } from '../SesionProvider';

export default function Login() {
  const { cuenta, aviso, limpiarAviso } = useSesion();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorCampo, setErrorCampo] = useState<string>();
  const [errorGlobal, setErrorGlobal] = useState<string>();
  const [cargando, setCargando] = useState(false);

  async function ingresar() {
    setErrorCampo(undefined);
    setErrorGlobal(undefined);
    limpiarAviso();
    setCargando(true);
    try {
      // Al entrar, el observador de Auth carga la sesión y la navegación redirige.
      await cuenta.login(email, password);
    } catch (e) {
      const err = aErrorApp(e);
      if (err.codigo === 'credenciales') setErrorCampo(err.mensaje);
      else setErrorGlobal(err.mensaje);
    } finally {
      setCargando(false);
    }
  }

  const mensaje = errorGlobal ?? aviso;
  return (
    <Pantalla titulo={BRAND_NAME}>
      <Texto variante="subtitle">Iniciar sesión</Texto>
      {mensaje ? (
        <Aviso tipo="error">
          <Texto>{mensaje}</Texto>
        </Aviso>
      ) : null}
      <Tarjeta>
        <Campo etiqueta="Email" valor={email} onCambio={setEmail} tipo="email" autoComplete="email" />
        <Campo
          etiqueta="Contraseña"
          valor={password}
          onCambio={setPassword}
          tipo="password"
          autoComplete="current-password"
          error={errorCampo}
        />
        <Boton
          titulo="Ingresar"
          onPress={() => void ingresar()}
          cargando={cargando}
          deshabilitado={!email.trim() || !password}
        />
      </Tarjeta>
      <Boton titulo="¿Olvidaste tu contraseña?" variante="secundario" onPress={() => router.push('/recuperar')} />
      <Boton titulo="Crear cuenta" variante="secundario" onPress={() => router.push('/registro')} />
    </Pantalla>
  );
}
