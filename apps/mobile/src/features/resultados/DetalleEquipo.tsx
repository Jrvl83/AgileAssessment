// Detalle de un equipo: cabecera (volver, nombre, QR) y pestañas Resultados · Plan.
import { cicloObjetivo, type CicloDoc } from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, IconoQr, Pantalla, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';
import { Plan } from '../plan/Plan';
import { BotonPublicar } from '../publicar/BotonPublicar';
import { Resultados } from './Resultados';

type Pestana = 'resultados' | 'plan';
const PESTANAS: { id: Pestana; titulo: string }[] = [
  { id: 'resultados', titulo: 'Resultados' },
  { id: 'plan', titulo: 'Plan' },
];

export default function DetalleEquipo() {
  const router = useRouter();
  const { c } = useTema();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const ctx = useContextoOrgSiLista();
  const orgId = ctx?.orgId ?? null;
  const datos = useDatos();
  const [pestana, setPestana] = useState<Pestana>('resultados');

  const eqs = useEnVivo<Equipo[]>(
    orgId ? (cb, err) => datos.equipos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos]
  );
  const cics = useEnVivo<CicloDoc[]>(
    orgId ? (cb, err) => datos.ciclos.escuchar(orgId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, datos]
  );
  const equipo = eqs.datos?.find((e) => e.id === id);
  const error = eqs.error ?? cics.error;
  const verQr = () => router.push(`/equipo/${id}/qr` as Href);

  return (
    <Pantalla>
      <View style={estilos.cabecera}>
        <Boton titulo="Volver" variante="secundario" onPress={() => router.back()} />
        {equipo ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`QR de ${equipo.nombre}`}
            onPress={verQr}
            style={({ pressed }) => [estilos.icono, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <IconoQr color={c.ink} />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Aviso tipo="error">
          <Texto>{error.mensaje}</Texto>
        </Aviso>
      ) : null}

      {eqs.cargando || cics.cargando ? (
        <ActivityIndicator accessibilityLabel="Cargando" color={c.action} style={estilos.espacio} />
      ) : equipo ? (
        <>
          <Texto variante="title">{equipo.nombre}</Texto>
          {cics.datos ? <BotonPublicar equipoId={equipo.id} ciclos={cics.datos} /> : null}
          <Boton
            titulo="Facilitar sesión"
            variante="secundario"
            onPress={() => router.push(`/equipo/${id}/facilitar` as Href)}
          />
          <View accessibilityRole="tablist" style={[estilos.pestanas, { borderColor: c.line }]}>
            {PESTANAS.map((p) => {
              const activa = p.id === pestana;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="tab"
                  accessibilityLabel={p.titulo}
                  accessibilityState={{ selected: activa }}
                  onPress={() => setPestana(p.id)}
                  style={[estilos.pestana, activa ? { backgroundColor: c.card, borderColor: c.line } : null]}
                >
                  <Texto variante="secondary" color={activa ? c.ink : c.ink2}>
                    {p.titulo}
                  </Texto>
                </Pressable>
              );
            })}
          </View>
          {pestana === 'resultados' ? (
            cics.datos ? (
              <Resultados equipoId={equipo.id} ciclos={cics.datos} onVerQr={verQr} />
            ) : null
          ) : (
            <Plan equipo={equipo} cicloPorDefecto={cicloObjetivo(cics.datos ?? [])?.nombre ?? ''} portalToken={null} />
          )}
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
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[1] ?? 8 },
  icono: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.control,
  },
  espacio: { marginTop: space[4] ?? 24 },
  pestanas: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.control, padding: 2, gap: 2 },
  pestana: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control - 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
});
