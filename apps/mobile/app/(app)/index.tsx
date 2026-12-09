// Inicio provisional: lo reemplaza "Tus equipos" (Tarea 11).
import { Boton, Pantalla, Texto } from '../../src/ui';
import { useSesion } from '../../src/features/cuenta/SesionProvider';

export default function Inicio() {
  const { datos, cerrarSesion } = useSesion();
  return (
    <Pantalla titulo="Tus equipos">
      <Texto>Hola, {datos?.nombre}.</Texto>
      <Boton titulo="Cerrar sesión" variante="secundario" onPress={() => void cerrarSesion().catch(() => {})} />
    </Pantalla>
  );
}
