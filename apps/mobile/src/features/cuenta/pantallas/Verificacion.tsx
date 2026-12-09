import { useEffect, useRef, useState } from 'react';
import { aErrorApp } from '../../../data/errores';
import { Aviso, Boton, Pantalla, Tarjeta, Texto } from '../../../ui';
import { useSesion } from '../SesionProvider';

const ESPERA_REENVIO_MS = 60_000;

export default function Verificacion() {
  const { cuenta, email, refrescar, cerrarSesion } = useSesion();
  const [comprobando, setComprobando] = useState(false);
  const [enfriando, setEnfriando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'info' | 'error' | 'exito'; texto: string }>();
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    [],
  );

  // Recarga el usuario y refresca el token (asegurarVerificacion dentro de leerSesion); si ya está
  // verificado, la navegación entra sola sin cerrar sesión.
  async function yaVerifique() {
    setAviso(undefined);
    setComprobando(true);
    try {
      const estado = await refrescar();
      if (estado === 'sinVerificar') {
        setAviso({ tipo: 'info', texto: 'Aún no aparece verificado. Abre el enlace del correo y vuelve a intentarlo.' });
      }
    } finally {
      setComprobando(false);
    }
  }

  async function reenviar() {
    setAviso(undefined);
    try {
      await cuenta.reenviarVerificacion();
      setAviso({ tipo: 'exito', texto: 'Te enviamos otro correo. Revisa también la carpeta de spam.' });
    } catch (e) {
      setAviso({ tipo: 'error', texto: aErrorApp(e).mensaje });
    }
    setEnfriando(true);
    temporizador.current = setTimeout(() => setEnfriando(false), ESPERA_REENVIO_MS);
  }

  return (
    <Pantalla titulo="Verifica tu email">
      <Tarjeta>
        <Texto>
          Te enviamos un enlace a {email ?? 'tu email'}. Ábrelo para activar tu cuenta y luego vuelve aquí.
        </Texto>
        {aviso ? (
          <Aviso tipo={aviso.tipo}>
            <Texto>{aviso.texto}</Texto>
          </Aviso>
        ) : null}
        <Boton titulo="Ya verifiqué" onPress={() => void yaVerifique()} cargando={comprobando} />
        <Boton titulo="Reenviar correo" variante="secundario" onPress={() => void reenviar()} deshabilitado={enfriando} />
      </Tarjeta>
      <Boton titulo="Cerrar sesión" variante="secundario" onPress={() => void cerrarSesion().catch(() => {})} />
    </Pantalla>
  );
}
