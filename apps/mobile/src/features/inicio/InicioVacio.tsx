import { useRouter } from 'expo-router';
import { Enlace, Pantalla, Tarjeta, Texto } from '../../ui';

// Inicio provisional: aún no hay equipos en la app (se crean desde la web).
export default function InicioVacio() {
  const router = useRouter();
  return (
    <Pantalla titulo="Tus equipos">
      <Tarjeta>
        <Texto>Pronto podrás crear equipos desde la app.</Texto>
      </Tarjeta>
      <Enlace titulo="Ajustes" onPress={() => router.push('/ajustes')} />
    </Pantalla>
  );
}
