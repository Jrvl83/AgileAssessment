// Confirmación tras publicar: el link del equipo y cómo compartirlo.
import type { CicloDoc } from '@agilelabs/domain';
import { cicloObjetivo } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, Pantalla, Tarjeta, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';

export default function Publicado() {
  const router = useRouter();
  const { c } = useTema();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const orgId = useContextoOrgSiLista()?.orgId ?? null;
  const datos = useDatos();
  const eqs = useEnVivo<Equipo[]>(
    orgId ? (cb, err) => datos.equipos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos],
  );
  const cics = useEnVivo<CicloDoc[]>(
    orgId ? (cb, err) => datos.ciclos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos],
  );
  const equipo = eqs.datos?.find((e) => e.id === id);
  const ciclo = cics.datos ? cicloObjetivo(cics.datos) : null;
  const [url, setUrl] = useState<string>();
  const [errorEnlace, setErrorEnlace] = useState<string>();
  const [errorCompartir, setErrorCompartir] = useState<string>();

  useEffect(() => {
    if (!orgId || !id) return;
    let activo = true;
    setUrl(undefined);
    setErrorEnlace(undefined);
    datos.enlaces.enlaceEquipo(orgId, id).then(
      (u) => activo && setUrl(u),
      (e) => activo && setErrorEnlace(aErrorApp(e).mensaje),
    );
    return () => {
      activo = false;
    };
  }, [orgId, id, datos]);

  async function compartir() {
    if (!url || !equipo) return;
    try {
      await Share.share({ message: `Mira los resultados de ${equipo.nombre}: ${url}` });
      setErrorCompartir(undefined);
    } catch {
      setErrorCompartir('No se pudo abrir el menú de compartir. Inténtalo de nuevo.');
    }
  }

  const error = errorEnlace ?? errorCompartir ?? eqs.error?.mensaje ?? cics.error?.mensaje;
  const volver = () => router.back();

  return (
    <Pantalla>
      {error ? (
        <Aviso tipo="error">
          <Texto>{error}</Texto>
        </Aviso>
      ) : null}
      {eqs.cargando || cics.cargando ? (
        <ActivityIndicator accessibilityLabel="Cargando" color={c.action} style={estilos.espacio} />
      ) : equipo ? (
        <>
          <Texto variante="title" accessibilityRole="header">
            Publicado
          </Texto>
          <Texto variante="secondary" tono="secundario">
            {ciclo ? `${equipo.nombre} · ${ciclo.nombre}` : equipo.nombre}
          </Texto>
          <Texto>{`${equipo.nombre} ya puede ver su resultado y su plan con este link.`}</Texto>
          <Tarjeta>
            {url ? (
              <Texto variante="secondary" selectable>
                {url}
              </Texto>
            ) : errorEnlace ? null : (
              <ActivityIndicator accessibilityLabel="Preparando el link" color={c.action} />
            )}
          </Tarjeta>
          <Boton titulo="Compartir" onPress={() => void compartir()} deshabilitado={!url} />
          <Boton titulo="Volver al equipo" variante="secundario" onPress={volver} />
        </>
      ) : eqs.datos ? (
        <Aviso tipo="error">
          <Texto>No encontramos este equipo. Puede que ya no exista.</Texto>
        </Aviso>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  espacio: { marginTop: space[4] ?? 24 },
});
