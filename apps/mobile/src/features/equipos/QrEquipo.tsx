import type { CicloDoc } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, Pantalla, Tarjeta, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';

const TAM_QR = 220;
// Excepción deliberada a la regla de tokens: el QR debe seguir siendo escaneable en tema oscuro.
const COLORES_QR = { color: 'black', backgroundColor: 'white' } as const;

export default function QrEquipo() {
  const router = useRouter();
  const { c } = useTema();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const datos = useDatos();

  const eqs = useEnVivo<Equipo[]>(
    orgId ? (cb, err) => datos.equipos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos]
  );
  const cics = useEnVivo<CicloDoc[]>(
    orgId ? (cb, err) => datos.ciclos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos]
  );
  const equipo = eqs.datos?.find((e) => e.id === id);
  const abierto = cics.datos?.find((x) => x.activo);

  const [url, setUrl] = useState<string>();
  const [errorEnlace, setErrorEnlace] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [errorAccion, setErrorAccion] = useState<string>();

  useEffect(() => {
    if (!orgId || !id) return;
    let activo = true;
    setUrl(undefined);
    setErrorEnlace(undefined);
    datos.enlaces.enlaceEquipo(orgId, id).then(
      (u) => activo && setUrl(u),
      (e) => activo && setErrorEnlace(aErrorApp(e).mensaje)
    );
    return () => {
      activo = false;
    };
  }, [orgId, id, datos]);

  async function copiar() {
    if (!url) return;
    try {
      await Clipboard.setStringAsync(url);
      setErrorAccion(undefined);
      setAviso('Link copiado');
    } catch {
      setAviso(undefined);
      setErrorAccion('No se pudo copiar el link. Inténtalo de nuevo.');
    }
  }

  async function compartir() {
    if (!url || !equipo) return;
    try {
      await Share.share({ message: `Responde la encuesta de ${equipo.nombre}: ${url}` });
      setErrorAccion(undefined);
    } catch {
      setErrorAccion('No se pudo abrir el menú de compartir. Inténtalo de nuevo.');
    }
  }

  const error = errorEnlace ?? errorAccion ?? eqs.error?.mensaje ?? cics.error?.mensaje;
  const cargando = eqs.cargando || cics.cargando;

  return (
    <Pantalla>
      <Boton titulo="Volver" variante="secundario" onPress={() => router.back()} />
      {error ? (
        <Aviso tipo="error">
          <Texto>{error}</Texto>
        </Aviso>
      ) : null}
      {cargando ? (
        <ActivityIndicator accessibilityLabel="Cargando" color={c.action} style={estilos.espacio} />
      ) : equipo ? (
        <>
          <Texto variante="title">{equipo.nombre}</Texto>
          {abierto ? (
            <Texto variante="secondary" tono="secundario">
              {abierto.nombre}
            </Texto>
          ) : cics.datos ? (
            <Aviso tipo="info">
              <Texto>No hay ciclo abierto: la encuesta no recibe respuestas</Texto>
              <Boton titulo="Nuevo ciclo" onPress={() => router.push('/ciclo/nuevo' as Href)} />
            </Aviso>
          ) : null}
          <Tarjeta>
            <View style={estilos.qr} accessible accessibilityLabel={`Código QR de la encuesta de ${equipo.nombre}`}>
              {url ? (
                <QRCode value={url} size={TAM_QR} quietZone={12} {...COLORES_QR} />
              ) : errorEnlace ? null : (
                <ActivityIndicator accessibilityLabel="Preparando el link" color={c.action} />
              )}
            </View>
            {url ? (
              <Texto variante="secondary" selectable>
                {url}
              </Texto>
            ) : null}
          </Tarjeta>
          {aviso ? (
            <Aviso tipo="exito">
              <Texto>{aviso}</Texto>
            </Aviso>
          ) : null}
          <Boton titulo="Copiar link" onPress={() => void copiar()} deshabilitado={!url} />
          <Boton titulo="Compartir" variante="secundario" onPress={() => void compartir()} deshabilitado={!url} />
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
  qr: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', minHeight: TAM_QR, minWidth: TAM_QR },
});
