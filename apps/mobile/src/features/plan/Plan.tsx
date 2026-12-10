// Plan de acción del equipo: acciones agrupadas por estado, con cambio de estado, borrado y alta.
import { DIMS } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import type { Accion, EstadoPlan } from '../../data/planes';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, Tarjeta, Texto, confirmar, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';
import { HojaAccion } from './HojaAccion';

interface Props {
  equipo: Equipo;
  cicloPorDefecto: string;
  portalToken: string | null;
}

const ORDEN: EstadoPlan[] = ['pendiente', 'en-curso', 'completado'];
const TITULO: Record<EstadoPlan, string> = { pendiente: 'Pendiente', 'en-curso': 'En curso', completado: 'Completado' };
const siguiente = (e: EstadoPlan): EstadoPlan => ORDEN[(ORDEN.indexOf(e) + 1) % ORDEN.length] ?? 'pendiente';
const dimension = (k: string) => DIMS.find((d) => d.key === k)?.label ?? k;

export function Plan({ equipo, cicloPorDefecto, portalToken }: Props) {
  const { c } = useTema();
  const datos = useDatos();
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const [hoja, setHoja] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Estado mostrado mientras se guarda un cambio; si falla se descarta y vuelve el del servidor.
  const [optimista, setOptimista] = useState<Record<string, EstadoPlan>>({});

  const acciones = useEnVivo<Accion[]>(
    orgId ? (cb, err) => datos.planes.escucharEquipo(orgId, equipo.id, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, equipo.id, datos],
  );

  const avanzar = async (a: Accion) => {
    const actual = optimista[a.id] ?? a.estado;
    setError(null);
    setOptimista((o) => ({ ...o, [a.id]: siguiente(actual) }));
    try {
      await datos.planes.cambiarEstado(a.id, siguiente(actual));
    } catch (e) {
      setError(aErrorApp(e).mensaje);
    } finally {
      setOptimista((o) => {
        const resto = { ...o };
        delete resto[a.id];
        return resto;
      });
    }
  };

  const eliminar = async (a: Accion) => {
    if (!(await confirmar('¿Eliminar esta acción?', `Se eliminará "${a.iniciativa}".`, { destructivo: true }))) return;
    setError(null);
    try {
      await datos.planes.borrar(a.id);
    } catch (e) {
      setError(aErrorApp(e).mensaje);
    }
  };

  const lista = (acciones.datos ?? []).map((a) => ({ ...a, estado: optimista[a.id] ?? a.estado }));

  return (
    <View style={estilos.raiz}>
      <Boton titulo="+ Acción" onPress={() => setHoja(true)} />
      {error ?? acciones.error?.mensaje ? (
        <Aviso tipo="error">
          <Texto>{error ?? acciones.error?.mensaje}</Texto>
        </Aviso>
      ) : null}
      {acciones.cargando ? (
        <ActivityIndicator accessibilityLabel="Cargando" color={c.action} />
      ) : lista.length === 0 && acciones.datos ? (
        <Tarjeta>
          <Texto variante="subtitle">Aún no hay acciones</Texto>
          <Texto variante="secondary" tono="secundario">
            Agrega la primera acción para el plan de {equipo.nombre}.
          </Texto>
        </Tarjeta>
      ) : (
        ORDEN.map((estado) => {
          const grupo = lista.filter((a) => a.estado === estado);
          if (grupo.length === 0) return null;
          return (
            <View key={estado} style={estilos.grupo}>
              <Texto variante="label" tono="secundario" accessibilityRole="header">
                {TITULO[estado]}
              </Texto>
              {grupo.map((a) => (
                <Tarjeta key={a.id}>
                  <Texto variante="body">{a.iniciativa}</Texto>
                  <Texto variante="secondary" tono="secundario">
                    {[a.responsable, a.fechaObjetivo, a.dimension ? dimension(a.dimension) : '', a.ciclo]
                      .filter(Boolean)
                      .join(' · ')}
                  </Texto>
                  {a.updatedByTeam ? (
                    <Texto variante="label" color={c.onActionSoft}>
                      Actualizado por el equipo
                    </Texto>
                  ) : null}
                  <View style={estilos.fila}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Estado: ${TITULO[a.estado]}. Avanzar a ${TITULO[siguiente(a.estado)]}`}
                      onPress={() => avanzar(a)}
                      style={[estilos.accion, { borderColor: c.line }]}
                    >
                      <Texto variante="secondary">{TITULO[a.estado]}</Texto>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar ${a.iniciativa}`}
                      onPress={() => eliminar(a)}
                      style={[estilos.accion, { borderColor: c.line }]}
                    >
                      <Texto variante="secondary" color={c.onActionSoft}>
                        Eliminar
                      </Texto>
                    </Pressable>
                  </View>
                </Tarjeta>
              ))}
            </View>
          );
        })
      )}
      {hoja ? (
        <HojaAccion
          equipo={equipo}
          cicloPorDefecto={cicloPorDefecto}
          portalToken={portalToken}
          onCreada={() => setHoja(false)}
          onCerrar={() => setHoja(false)}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: space[2] ?? 12 },
  grupo: { gap: space[1] ?? 8 },
  fila: { flexDirection: 'row', gap: space[1] ?? 8 },
  accion: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: space[2] ?? 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 10,
  },
});
