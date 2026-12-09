import { useRouter } from 'expo-router';
import { useState } from 'react';
import { aErrorApp } from '../../../data/errores';
import { Aviso, Boton, Campo, Pantalla, Tarjeta, Texto } from '../../../ui';
import { AceptacionLegal } from '../legales';
import { useSesion } from '../SesionProvider';

export const PASSWORD_MINIMA = 12;

export default function Registro() {
  const { registrar, limpiarAviso } = useSesion();
  const router = useRouter();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acepta, setAcepta] = useState(false);
  const [errorPassword, setErrorPassword] = useState<string>();
  const [error, setError] = useState<string>();
  const [cargando, setCargando] = useState(false);

  const completo = acepta && nombre.trim() !== '' && email.trim() !== '' && password !== '';

  async function enviar() {
    setError(undefined);
    if (password.length < PASSWORD_MINIMA) {
      setErrorPassword(`Mínimo ${PASSWORD_MINIMA} caracteres`);
      return;
    }
    setErrorPassword(undefined);
    limpiarAviso();
    setCargando(true);
    try {
      await registrar({ nombre: nombre.trim(), email: email.trim(), password });
    } catch (e) {
      setError(aErrorApp(e).mensaje);
    } finally {
      setCargando(false);
    }
  }

  return (
    <Pantalla titulo="Crear cuenta">
      <Tarjeta>
        <Campo etiqueta="Nombre" valor={nombre} onCambio={setNombre} autoComplete="name" />
        <Campo etiqueta="Email" valor={email} onCambio={setEmail} tipo="email" autoComplete="email" />
        <Campo
          etiqueta="Contraseña"
          valor={password}
          onCambio={setPassword}
          tipo="password"
          autoComplete="new-password"
          error={errorPassword}
        />
        <Texto variante="label" tono="secundario">
          Usa al menos {PASSWORD_MINIMA} caracteres.
        </Texto>
        <AceptacionLegal marcada={acepta} onCambio={setAcepta} />
        {error ? (
          <Aviso tipo="error">
            <Texto>{error}</Texto>
          </Aviso>
        ) : null}
        <Boton titulo="Crear cuenta" onPress={() => void enviar()} cargando={cargando} deshabilitado={!completo} />
      </Tarjeta>
      <Boton titulo="Ya tengo cuenta" variante="secundario" onPress={() => router.replace('/login')} />
    </Pantalla>
  );
}
