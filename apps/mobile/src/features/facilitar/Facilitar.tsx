// Facilitar sesión: en teléfono es la guía del coach (datos, preguntas, IA y "+ Acción al plan");
// en pantalla ancha (≥768: tablet, web, teléfono horizontal) es la presentación para compartir.
// El estado (paso, acciones creadas, análisis) vive aquí para que girar el teléfono no lo pierda.
import { cicloObjetivo, pasosFacilitacion, type CicloDoc } from '@agilelabs/domain';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, useWindowDimensions } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, Pantalla, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';
import { HojaConsentimiento } from '../ia/HojaConsentimiento';
import { useAnalisisIA } from '../ia/useAnalisisIA';
import { HojaAccion, type AccionCreada } from '../plan/HojaAccion';
import { useResultadosEquipo } from '../resultados/useResultadosEquipo';
import { clavePaso, contenidoPaso, fechaLarga } from './contenidoPaso';
import { PasoGuia } from './PasoGuia';
import { PasoPresentacion } from './PasoPresentacion';

export const ANCHO_PRESENTACION = 768;

export default function Facilitar() {
  useKeepAwake();
  const router = useRouter();
  const { c } = useTema();
  const { width } = useWindowDimensions();
  const presentacion = width >= ANCHO_PRESENTACION;
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const datos = useDatos();

  // Girar el teléfono a horizontal pasa a la presentación: se desbloquea el giro solo aquí y al salir
  // se vuelve a bloquear en vertical (como el resto de la app). En web no aplica.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.unlockAsync().catch(() => {});
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  const eqs = useEnVivo<Equipo[]>(
    orgId ? (cb, err) => datos.equipos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos]
  );
  const cics = useEnVivo<CicloDoc[]>(
    orgId ? (cb, err) => datos.ciclos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos]
  );
  const equipo = eqs.datos?.find((e) => e.id === id);
  const ciclo = useMemo(() => cicloObjetivo(cics.datos ?? []), [cics.datos]);
  const res = useResultadosEquipo(id, ciclo);
  // Solo escucha el análisis guardado: generar (y gastar cupo) lo decide el coach.
  const ia = useAnalisisIA(id, ciclo, res.respuestas, res.cargando);

  const pasos = useMemo(() => pasosFacilitacion(ia.guardado), [ia.guardado]);
  const [clave, setClave] = useState<string>('portada');
  const indice = Math.max(
    0,
    pasos.findIndex((p) => clavePaso(p) === clave)
  );
  const paso = pasos[indice] ?? pasos[0];
  const ir = useCallback(
    (delta: number) => {
      const destino = pasos[Math.min(pasos.length - 1, Math.max(0, indice + delta))];
      if (destino) setClave(clavePaso(destino));
    },
    [pasos, indice]
  );

  const [hoja, setHoja] = useState<{ dimension?: string } | null>(null);
  const [creadas, setCreadas] = useState<AccionCreada[]>([]);
  const [fecha] = useState(() => fechaLarga(new Date()));

  // ←/→ en web, solo en la presentación y sin una hoja abierta (no interferir al escribir).
  useEffect(() => {
    if (Platform.OS !== 'web' || !presentacion || hoja || typeof document === 'undefined') return;
    const alTeclear = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowRight') ir(1);
      else if (ev.key === 'ArrowLeft') ir(-1);
      else return;
      ev.preventDefault();
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [presentacion, hoja, ir]);

  const error = eqs.error ?? cics.error ?? res.error;
  if (error || eqs.cargando || cics.cargando || !equipo || !ciclo || res.cargando || !paso) {
    return (
      <Pantalla>
        <Boton titulo="Volver" variante="secundario" onPress={() => router.back()} />
        {error ? (
          <Aviso tipo="error">
            <Texto>{error.mensaje}</Texto>
          </Aviso>
        ) : eqs.cargando || cics.cargando || res.cargando ? (
          <ActivityIndicator accessibilityLabel="Cargando" color={c.action} />
        ) : !equipo ? (
          <Aviso tipo="error">
            <Texto>No encontramos este equipo. Puede que ya no exista.</Texto>
          </Aviso>
        ) : (
          <Texto variante="secondary" tono="secundario">
            Abre un ciclo para que el equipo responda la encuesta antes de facilitar.
          </Texto>
        )}
      </Pantalla>
    );
  }

  const contenido = contenidoPaso(paso, {
    equipo: equipo.nombre,
    ciclo: ciclo.nombre,
    fecha,
    stats: res.stats,
    ia: ia.guardado,
  });
  const comun = {
    contenido,
    indice,
    total: pasos.length,
    onAnterior: () => ir(-1),
    onSiguiente: () => ir(1),
    onSalir: () => router.back(),
    creadas,
  };

  return (
    <>
      {presentacion ? (
        <PasoPresentacion {...comun} />
      ) : (
        <PasoGuia {...comun} ia={ia} onAccion={(dimension) => setHoja({ dimension })} />
      )}
      {hoja ? (
        <HojaAccion
          equipo={equipo}
          // Como la web: la acción va al ciclo abierto; con el ciclo ya cerrado, sin ciclo.
          cicloPorDefecto={ciclo.activo ? ciclo.nombre : ''}
          dimensionPorDefecto={hoja.dimension}
          onCreada={(a) => {
            setCreadas((xs) => [...xs, a]);
            setHoja(null);
          }}
          onCerrar={() => setHoja(null)}
        />
      ) : null}
      <HojaConsentimiento
        visible={ia.pedirConsentimiento}
        onAceptar={() => void ia.aceptarYReintentar()}
        onCerrar={ia.cancelarConsentimiento}
      />
    </>
  );
}
