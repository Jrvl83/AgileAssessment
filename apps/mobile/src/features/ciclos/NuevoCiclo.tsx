import type { CicloDoc } from '@agilelabs/domain';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import { sugerirNombreCiclo } from '../../data/ciclos';
import { aErrorApp } from '../../data/errores';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, Campo, Pantalla, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';

export default function NuevoCiclo() {
  const router = useRouter();
  const { c } = useTema();
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const datos = useDatos();
  const cics = useEnVivo<CicloDoc[]>(
    orgId ? (cb, err) => datos.ciclos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos],
  );
  const lista = cics.datos;
  const abierto = lista?.find((x) => x.activo);

  const [nombre, setNombre] = useState('');
  const [tocado, setTocado] = useState(false);
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  // Sugiere el nombre en cuanto llegan los ciclos, mientras no se haya editado.
  useEffect(() => {
    if (lista && !tocado) setNombre(sugerirNombreCiclo(lista));
  }, [lista, tocado]);

  async function crear() {
    if (!ctx || !lista || guardando) return;
    setError(undefined);
    setGuardando(true);
    try {
      await datos.ciclos.crearYAbrir(ctx, nombre, lista);
      router.back();
    } catch (e) {
      setError(aErrorApp(e).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Pantalla>
      <Texto variante="title">Nuevo ciclo</Texto>
      {cics.error ? (
        <Aviso tipo="error">
          <Texto>{cics.error.mensaje}</Texto>
        </Aviso>
      ) : null}
      {cics.cargando || !lista ? (
        cics.error ? null : <ActivityIndicator accessibilityLabel="Cargando ciclos" color={c.action} />
      ) : (
        <>
          <Texto variante="secondary" tono="secundario">
            Cada ciclo agrupa las respuestas de un periodo para comparar a tus equipos.
          </Texto>
          <Campo
            etiqueta="Nombre del ciclo"
            valor={nombre}
            onCambio={(v) => {
              setTocado(true);
              setNombre(v);
              setError(undefined);
            }}
            error={error}
          />
          {abierto ? (
            <Aviso tipo="info">
              <Texto>{`Se cerrará «${abierto.nombre}».`}</Texto>
            </Aviso>
          ) : null}
          <Boton titulo="Crear y abrir" onPress={() => void crear()} cargando={guardando} />
          <Boton titulo="Cancelar" variante="secundario" onPress={() => router.back()} />
        </>
      )}
    </Pantalla>
  );
}
