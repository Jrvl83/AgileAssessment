import { Boton, Pantalla, Tarjeta, Texto, useTema, type ModoTema } from '../../../ui';
import { useSesion } from '../SesionProvider';
import EliminarCuenta from './EliminarCuenta';

const MODOS: { modo: ModoTema; titulo: string }[] = [
  { modo: 'light', titulo: 'Claro' },
  { modo: 'dark', titulo: 'Oscuro' },
  { modo: 'system', titulo: 'Sistema' },
];

export default function Ajustes() {
  const { modo, setModo } = useTema();
  const { cerrarSesion, email } = useSesion();
  return (
    <Pantalla titulo="Ajustes">
      {email ? <Texto variante="secondary">{email}</Texto> : null}
      <Tarjeta>
        <Texto variante="subtitle">Tema</Texto>
        {MODOS.map((m) => (
          <Boton
            key={m.modo}
            titulo={m.titulo}
            variante={modo === m.modo ? 'primario' : 'secundario'}
            onPress={() => setModo(m.modo)}
          />
        ))}
      </Tarjeta>
      <Boton titulo="Cerrar sesión" variante="secundario" onPress={() => void cerrarSesion().catch(() => {})} />
      <EliminarCuenta />
    </Pantalla>
  );
}
