import {
  cicloObjetivo,
  estadisticasEquipo,
  respuestasDelCiclo,
  type CicloDoc,
  type EstadisticasEquipo,
} from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp, type ErrorApp } from '../../data/errores';
import type { Respuesta } from '../../data/respuestas';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, Pantalla, Tarjeta, Texto, confirmar, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';
import { CerrarCiclo } from '../ciclos/CerrarCiclo';
import { CicloActual } from './CicloActual';
import { HojaEquipo, type ModoHojaEquipo } from './HojaEquipo';
import { TarjetaEquipo } from './TarjetaEquipo';

export const MENSAJE_ELIMINAR =
  'Se elimina el equipo y su página para el equipo. Las respuestas no se borran, pero dejarán de verse.';

// Rutas de tareas posteriores (aún no existen en el árbol de rutas tipado).
const rutas = {
  nuevoCiclo: '/ciclo/nuevo' as Href,
  equipo: (id: string) => `/equipo/${id}` as Href,
  qr: (id: string) => `/equipo/${id}/qr` as Href,
};

export default function TusEquipos() {
  const router = useRouter();
  const { c } = useTema();
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const datos = useDatos();

  // Suscripciones de la org; sin sesión lista (al salir) no se suscribe.
  function deLaOrg<T>(escuchar: (orgId: string, cb: (v: T) => void, err: (e: unknown) => void) => () => void) {
    return orgId
      ? (cb: (v: T) => void, err: (e: ErrorApp) => void) => escuchar(orgId, cb, (e) => err(aErrorApp(e)))
      : null;
  }
  const eqs = useEnVivo<Equipo[]>(deLaOrg(datos.equipos.escuchar), [orgId, datos]);
  const cics = useEnVivo<CicloDoc[]>(deLaOrg(datos.ciclos.escuchar), [orgId, datos]);
  const resps = useEnVivo<Respuesta[]>(deLaOrg(datos.respuestas.escucharOrg), [orgId, datos]);

  const [hoja, setHoja] = useState<ModoHojaEquipo | null>(null);
  const [verArchivados, setVerArchivados] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string>();
  const [cerrando, setCerrando] = useState(false);

  const ciclo = useMemo(() => cicloObjetivo(cics.datos ?? []), [cics.datos]);
  const delCiclo = useMemo(() => (ciclo ? respuestasDelCiclo(resps.datos ?? [], ciclo) : []), [ciclo, resps.datos]);
  const stats = useMemo(() => {
    const m = new Map<string, EstadisticasEquipo | null>();
    for (const e of eqs.datos ?? []) m.set(e.id, estadisticasEquipo(delCiclo.filter((r) => r.equipoId === e.id)));
    return m;
  }, [eqs.datos, delCiclo]);

  const activos = (eqs.datos ?? []).filter((e) => e.activo);
  const archivados = (eqs.datos ?? []).filter((e) => !e.activo);
  const cargando = eqs.cargando || cics.cargando || resps.cargando;
  // Con un error de lectura no hay datos: no se muestran estados vacíos que no son reales.
  const hayEquipos = eqs.datos !== undefined;
  const hayCiclos = cics.datos !== undefined && resps.datos !== undefined;
  const errorLectura = eqs.error ?? cics.error ?? resps.error;

  async function accion(f: () => Promise<void>) {
    setErrorAccion(undefined);
    try {
      await f();
    } catch (e) {
      setErrorAccion(aErrorApp(e).mensaje);
    }
  }

  function cambiarActivo(e: Equipo) {
    setHoja(null);
    void accion(() => datos.equipos.cambiarActivo(e.id, !e.activo));
  }

  function eliminar(e: Equipo) {
    // La confirmación se pide con el menú aún abierto: en iOS un Alert lanzado mientras un
    // Modal se está cerrando puede no llegar a mostrarse.
    void accion(async () => {
      const ok = await confirmar(`¿Eliminar «${e.nombre}»?`, MENSAJE_ELIMINAR, { destructivo: true });
      setHoja(null);
      if (ok) await datos.equipos.borrar(e.id);
    });
  }

  function tarjeta(e: Equipo, archivado: boolean) {
    return (
      <TarjetaEquipo
        key={e.id}
        equipo={e}
        stats={stats.get(e.id) ?? null}
        archivado={archivado}
        onAbrir={() => router.push(rutas.equipo(e.id))}
        onQr={archivado ? undefined : () => router.push(rutas.qr(e.id))}
        onMenu={() => setHoja({ tipo: 'menu', equipo: e })}
      />
    );
  }

  return (
    <Pantalla>
      <View style={estilos.cabecera}>
        <Texto variante="title" style={estilos.titulo}>
          Tus equipos
        </Texto>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Ajustes"
          onPress={() => router.push('/ajustes')}
          style={({ pressed }) => [estilos.ajustes, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Texto variante="secondary" color={c.action} style={estilos.ajustesTexto}>
            Ajustes
          </Texto>
        </Pressable>
      </View>

      {errorLectura ? (
        <Aviso tipo="error">
          <Texto>{errorLectura.mensaje}</Texto>
        </Aviso>
      ) : null}
      {errorAccion ? (
        <Aviso tipo="error">
          <Texto>{errorAccion}</Texto>
        </Aviso>
      ) : null}

      {cargando ? (
        <ActivityIndicator accessibilityLabel="Cargando equipos" color={c.action} style={estilos.cargando} />
      ) : (
        <>
          {hayCiclos ? (
            <CicloActual
              ciclo={ciclo}
              respuestas={delCiclo.length}
              onNuevo={() => router.push(rutas.nuevoCiclo)}
              onCerrar={() => setCerrando(true)}
            />
          ) : null}

          {hayEquipos && activos.length === 0 && archivados.length === 0 ? (
            <Tarjeta>
              <Texto variante="subtitle">Crea tu primer equipo</Texto>
              <Texto variante="secondary" tono="secundario">
                Cada equipo tiene su propio QR para responder la encuesta del ciclo.
              </Texto>
            </Tarjeta>
          ) : null}

          <View style={estilos.lista}>{activos.map((e) => tarjeta(e, false))}</View>

          {hayEquipos ? <Boton titulo="Nuevo equipo" onPress={() => setHoja({ tipo: 'crear' })} /> : null}

          {archivados.length ? (
            <View style={estilos.lista}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Archivados (${archivados.length})`}
                accessibilityState={{ expanded: verArchivados }}
                onPress={() => setVerArchivados((v) => !v)}
                style={[estilos.plegable, { borderColor: c.line }]}
              >
                <Texto variante="secondary" tono="secundario">{`Archivados (${archivados.length})`}</Texto>
                <Texto variante="secondary" tono="secundario">
                  {verArchivados ? '▴' : '▾'}
                </Texto>
              </Pressable>
              {verArchivados ? archivados.map((e) => tarjeta(e, true)) : null}
            </View>
          ) : null}
        </>
      )}

      {ciclo?.activo ? (
        <CerrarCiclo
          visible={cerrando}
          ciclo={ciclo}
          equipos={eqs.datos ?? []}
          respuestas={resps.datos ?? []}
          onCerrar={() => setCerrando(false)}
        />
      ) : null}

      {ctx ? (
        <HojaEquipo
          modo={hoja}
          ctx={ctx}
          onCerrar={() => setHoja(null)}
          onModo={setHoja}
          onCambiarActivo={cambiarActivo}
          onEliminar={eliminar}
        />
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[1] ?? 8 },
  titulo: { flexShrink: 1 },
  ajustes: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  ajustesTexto: { textDecorationLine: 'underline' },
  cargando: { marginTop: space[4] ?? 24 },
  lista: { gap: space[2] ?? 12 },
  plegable: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space[1] ?? 8,
  },
});
