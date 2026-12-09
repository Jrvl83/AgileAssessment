import { useState } from 'react';
import { aErrorApp } from '../../../data/errores';
import { Aviso, Boton, Pantalla, Tarjeta, Texto } from '../../../ui';
import { AceptacionLegal } from '../legales';
import { useSesion } from '../SesionProvider';

// Las versiones de términos o privacidad cambiaron desde la última aceptación.
export default function AceptarLegales() {
  const { cuenta, refrescar, cerrarSesion } = useSesion();
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState<string>();
  const [cargando, setCargando] = useState(false);

  async function enviar() {
    setError(undefined);
    setCargando(true);
    try {
      await cuenta.aceptarLegales();
      await refrescar();
    } catch (e) {
      setError(aErrorApp(e).mensaje);
    } finally {
      setCargando(false);
    }
  }

  return (
    <Pantalla titulo="Condiciones actualizadas">
      <Texto tono="secundario">Para continuar, acepta las condiciones vigentes.</Texto>
      <Tarjeta>
        <AceptacionLegal marcada={acepta} onCambio={setAcepta} />
        {error ? (
          <Aviso tipo="error">
            <Texto>{error}</Texto>
          </Aviso>
        ) : null}
        <Boton titulo="Aceptar y continuar" onPress={() => void enviar()} cargando={cargando} deshabilitado={!acepta} />
      </Tarjeta>
      <Boton titulo="Cerrar sesión" variante="secundario" onPress={() => void cerrarSesion().catch(() => {})} />
    </Pantalla>
  );
}
