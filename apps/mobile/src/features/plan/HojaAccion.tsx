// Hoja para agregar una acción al plan del equipo. La reutiliza Facilitar (con la dimensión del foco).
import { DIMS } from '@agilelabs/domain';
import { radius, space } from '@agilelabs/tokens';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { Aviso, Boton, Campo, Hoja, Texto, useTema } from '../../ui';
import { useContextoOrgSiLista } from '../cuenta/useContextoOrg';

/** Lo que se acaba de crear (Facilitar lo lista en el cierre). */
export interface AccionCreada {
  id: string;
  iniciativa: string;
  responsable: string;
  fechaObjetivo: string;
  dimension: string;
}

interface Props {
  equipo: Equipo;
  cicloPorDefecto: string;
  dimensionPorDefecto?: string;
  onCreada: (accion: AccionCreada) => void;
  /** Cierra la hoja sin crear (tocar el fondo o "atrás"). */
  onCerrar: () => void;
  /** Token del portal del equipo; si falta, el servidor lo completa. */
  portalToken?: string | null;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (f: string) => {
  if (!FECHA.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
};

export function HojaAccion({
  equipo,
  cicloPorDefecto,
  dimensionPorDefecto,
  onCreada,
  onCerrar,
  portalToken = null,
}: Props) {
  const { c } = useTema();
  const datos = useDatos();
  const ctx = useContextoOrgSiLista();
  const [iniciativa, setIniciativa] = useState('');
  const [responsable, setResponsable] = useState('');
  const [fecha, setFecha] = useState('');
  const [dimension, setDimension] = useState(dimensionPorDefecto ?? '');
  const [errorFecha, setErrorFecha] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const agregar = async () => {
    if (!ctx || guardando) return;
    const f = fecha.trim();
    if (f && !fechaValida(f)) {
      setErrorFecha('Usa el formato AAAA-MM-DD.');
      return;
    }
    setErrorFecha(undefined);
    setError(null);
    setGuardando(true);
    try {
      const id = await datos.planes.crear(
        ctx,
        equipo,
        { iniciativa, responsable, fechaObjetivo: f, dimension, ciclo: cicloPorDefecto },
        portalToken
      );
      onCreada({ id, iniciativa: iniciativa.trim(), responsable: responsable.trim(), fechaObjetivo: f, dimension });
    } catch (e) {
      setError(aErrorApp(e).mensaje);
      setGuardando(false);
    }
  };

  return (
    <Hoja visible titulo="Nueva acción" onCerrar={onCerrar}>
      {error ? (
        <Aviso tipo="error">
          <Texto>{error}</Texto>
        </Aviso>
      ) : null}
      <Campo etiqueta="Iniciativa" valor={iniciativa} onCambio={setIniciativa} />
      <Campo etiqueta="Responsable" valor={responsable} onCambio={setResponsable} />
      <Campo etiqueta="Fecha objetivo" valor={fecha} onCambio={setFecha} placeholder="AAAA-MM-DD" error={errorFecha} />
      <Texto variante="label" tono="secundario">
        Dimensión
      </Texto>
      <View style={estilos.chips}>
        {DIMS.map((d) => {
          const activa = d.key === dimension;
          return (
            <Pressable
              key={d.key}
              accessibilityRole="button"
              accessibilityLabel={d.label}
              accessibilityState={{ selected: activa }}
              onPress={() => setDimension(activa ? '' : d.key)}
              style={[
                estilos.chip,
                { borderColor: activa ? c.action : c.line, backgroundColor: activa ? c.actionSoft : 'transparent' },
              ]}
            >
              <Texto variante="secondary" color={activa ? c.onActionSoft : c.ink2}>
                {d.label}
              </Texto>
            </Pressable>
          );
        })}
      </View>
      <Texto variante="secondary" tono="secundario">
        Ciclo: {cicloPorDefecto || 'sin ciclo'}
      </Texto>
      <Boton titulo="Agregar" onPress={agregar} deshabilitado={!iniciativa.trim()} cargando={guardando} />
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] ?? 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space[2] ?? 12,
    borderRadius: radius.control,
    borderWidth: 1,
  },
});
