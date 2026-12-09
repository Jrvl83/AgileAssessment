import { useState } from 'react';
import { aErrorApp } from '../../../data/errores';
import { Aviso, Boton, Campo, Pantalla, Tarjeta, Texto } from '../../../ui';
import { AceptacionLegal } from '../legales';
import { useSesion } from '../SesionProvider';

// Registro a medias (la app se cerró entre crear el usuario y completarRegistro, o este falló).
export default function CompletarRegistro() {
  const { cuenta, nombreSugerido, aviso, limpiarAviso, refrescar, cerrarSesion } = useSesion();
  const [nombre, setNombre] = useState(nombreSugerido);
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState<string>();
  const [cargando, setCargando] = useState(false);

  async function enviar() {
    setError(undefined);
    limpiarAviso();
    setCargando(true);
    try {
      await cuenta.completarRegistro(nombre.trim());
      await refrescar();
    } catch (e) {
      setError(aErrorApp(e).mensaje);
    } finally {
      setCargando(false);
    }
  }

  const mensaje = error ?? aviso;
  return (
    <Pantalla titulo="Completar registro">
      <Texto tono="secundario">Tu cuenta se creó pero falta terminar el registro.</Texto>
      <Tarjeta>
        <Campo etiqueta="Nombre" valor={nombre} onCambio={setNombre} autoComplete="name" />
        <AceptacionLegal marcada={acepta} onCambio={setAcepta} />
        {mensaje ? (
          <Aviso tipo="error">
            <Texto>{mensaje}</Texto>
          </Aviso>
        ) : null}
        <Boton
          titulo="Completar registro"
          onPress={() => void enviar()}
          cargando={cargando}
          deshabilitado={!acepta || nombre.trim() === ''}
        />
      </Tarjeta>
      <Boton titulo="Cerrar sesión" variante="secundario" onPress={() => void cerrarSesion().catch(() => {})} />
    </Pantalla>
  );
}
