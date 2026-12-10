// Publicar los resultados del ciclo objetivo al equipo, más el menú ⋯ (Despublicar, Regenerar link).
import { cicloObjetivo, type CicloDoc } from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import { aErrorApp } from '../../data/errores';
import type { Portal } from '../../data/publicacion';
import { useEnVivo } from '../../data/vivo';
import { Aviso, Boton, confirmar, Hoja, IconoMas, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';
import { useResultadosEquipo } from '../resultados/useResultadosEquipo';

const MINIMO_ANONIMATO = 3;

interface Props {
  equipoId: string;
  /** Ciclos de la org, ordenados (ordenarCiclos). */
  ciclos: CicloDoc[];
}

export function BotonPublicar({ equipoId, ciclos }: Props) {
  const router = useRouter();
  const { c } = useTema();
  const datos = useDatos();
  const orgId = useContextoOrgSiLista()?.orgId ?? null;
  const ciclo = useMemo(() => cicloObjetivo(ciclos), [ciclos]);
  // Mismo hook que Resultados: Firestore comparte la consulta, así que no se duplica la lectura en el servidor.
  const { respuestas, cargando } = useResultadosEquipo(equipoId, ciclo);
  const portal = useEnVivo<Portal | null>(
    orgId ? (cb, err) => datos.publicacion.escucharPortal(orgId, equipoId, cb, (e) => err(aErrorApp(e))) : null,
    [orgId, equipoId, datos],
  );
  const enCurso = useRef(false);
  const [menu, setMenu] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [info, setInfo] = useState<string>();

  if (!ciclo) return null;
  const cicloId = ciclo.id;
  const publicado = Boolean(portal.datos?.publicaciones[cicloId]);

  // Guarda tomada antes de cualquier confirmación: un segundo toque rápido no repite la acción.
  async function conGuarda(accion: () => Promise<void>) {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError(undefined);
    setAviso(undefined);
    setInfo(undefined);
    try {
      await accion();
    } catch (e) {
      setError(aErrorApp(e, 'cuenta').mensaje);
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  }

  const publicar = () =>
    conGuarda(async () => {
      const n = respuestas.length;
      if (n === 0) {
        setInfo('Aún no hay respuestas en este ciclo.');
        return;
      }
      if (n < MINIMO_ANONIMATO) {
        const solo = n === 1 ? 'Solo hay 1 respuesta.' : `Solo hay ${n} respuestas.`;
        const ok = await confirmar(
          'Pocas respuestas',
          `${solo} Con pocas respuestas el resultado puede identificar a alguien. ¿Publicar igual?`,
          { aceptar: 'Publicar' },
        );
        if (!ok) return;
      }
      await datos.publicacion.publicar(equipoId, cicloId);
      router.push(`/equipo/${equipoId}/publicado` as Href);
    });

  const despublicar = () => {
    setMenu(false);
    return conGuarda(async () => {
      const ok = await confirmar(
        'Despublicar',
        'El equipo dejará de ver los resultados de este ciclo en su link.',
        { destructivo: true, aceptar: 'Despublicar' },
      );
      if (!ok) return;
      await datos.publicacion.despublicar(equipoId, cicloId);
      setAviso('Resultados despublicados.');
    });
  };

  const regenerar = () => {
    setMenu(false);
    return conGuarda(async () => {
      const ok = await confirmar(
        'Regenerar link',
        'El QR y el link actuales dejarán de funcionar. Tendrás que compartir el nuevo.',
        { destructivo: true, aceptar: 'Regenerar' },
      );
      if (!ok) return;
      await datos.publicacion.regenerarEnlace(equipoId);
      setAviso('Link regenerado. Comparte el nuevo desde el QR.');
    });
  };

  return (
    <View style={estilos.columna}>
      <View style={estilos.fila}>
        <View style={estilos.flexible}>
          <Boton
            titulo={publicado ? 'Republicar' : 'Publicar al equipo'}
            onPress={() => void publicar()}
            deshabilitado={ocupado || portal.cargando || cargando || !!portal.error}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Más acciones"
          onPress={() => setMenu(true)}
          style={({ pressed }) => [estilos.icono, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}
        >
          <IconoMas color={c.ink} />
        </Pressable>
      </View>
      {error || portal.error ? (
        <Aviso tipo="error">
          {/* Sin el portal no se sabe si el ciclo ya está publicado: se avisa en vez de ofrecer "Publicar". */}
          <Texto>{error ?? portal.error?.mensaje}</Texto>
        </Aviso>
      ) : null}
      {info ? (
        <Aviso tipo="info">
          <Texto>{info}</Texto>
        </Aviso>
      ) : null}
      {aviso ? (
        <Aviso tipo="exito">
          <Texto>{aviso}</Texto>
        </Aviso>
      ) : null}
      <Hoja visible={menu} titulo="Más acciones" onCerrar={() => setMenu(false)}>
        {publicado ? <Boton titulo="Despublicar" variante="secundario" onPress={() => void despublicar()} /> : null}
        <Boton titulo="Regenerar link" variante="secundario" onPress={() => void regenerar()} />
      </Hoja>
    </View>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: space[2] ?? 12 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: space[1] ?? 8 },
  flexible: { flex: 1 },
  icono: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.control,
  },
});
