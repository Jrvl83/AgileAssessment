import { space } from '@agilelabs/tokens';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Categoria, Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { Aviso, Boton, Campo, Hoja, Texto } from '../../ui';

export const CATEGORIAS: Categoria[] = ['Software', 'Conocimiento', 'Operaciones', 'Otro'];

export type ModoHojaEquipo =
  | { tipo: 'crear' }
  | { tipo: 'menu'; equipo: Equipo }
  | { tipo: 'categoria'; equipo: Equipo };

interface Props {
  /** null = hoja cerrada. */
  modo: ModoHojaEquipo | null;
  ctx: { orgId: string; uid: string };
  onCerrar: () => void;
  /** Cambia de contenido sin cerrar la hoja (iOS no presenta bien un Modal mientras otro se cierra). */
  onModo: (m: ModoHojaEquipo) => void;
  onCambiarActivo: (e: Equipo) => void;
  onEliminar: (e: Equipo) => void;
}

// Una sola hoja para el equipo: crear (nombre y categoría opcional), menú de opciones y cambio de
// categoría. Si la escritura falla, muestra el error y deja la hoja abierta con lo escrito.
export function HojaEquipo({ modo, ctx, onCerrar, onModo, onCambiarActivo, onEliminar }: Props) {
  const { equipos } = useDatos();
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  // Reinicia el formulario cada vez que se abre.
  useEffect(() => {
    setNombre('');
    setCategoria(modo?.tipo === 'categoria' ? (modo.equipo.category ?? null) : null);
    setError(undefined);
    setGuardando(false);
  }, [modo]);

  const crear = modo?.tipo === 'crear';
  const puede = !guardando && (!crear || nombre.trim().length > 0);

  async function guardar() {
    if (!modo || modo.tipo === 'menu' || !puede) return;
    setError(undefined);
    setGuardando(true);
    try {
      if (modo.tipo === 'crear') {
        await equipos.crear(ctx, { nombre: nombre.trim(), ...(categoria ? { category: categoria } : {}) });
      } else {
        await equipos.cambiarCategoria(modo.equipo.id, categoria);
      }
      onCerrar();
    } catch (e) {
      setError(aErrorApp(e).mensaje);
      setGuardando(false);
    }
  }

  if (modo?.tipo === 'menu') {
    const e = modo.equipo;
    return (
      <Hoja visible titulo={e.nombre} onCerrar={onCerrar}>
        <Boton titulo="Categoría" variante="secundario" onPress={() => onModo({ tipo: 'categoria', equipo: e })} />
        <Boton titulo={e.activo ? 'Archivar' : 'Activar'} variante="secundario" onPress={() => onCambiarActivo(e)} />
        <Boton titulo="Eliminar" variante="peligro" onPress={() => onEliminar(e)} />
      </Hoja>
    );
  }

  return (
    <Hoja
      visible={modo !== null}
      titulo={crear ? 'Nuevo equipo' : `Categoría de ${modo?.tipo === 'categoria' ? modo.equipo.nombre : ''}`}
      onCerrar={onCerrar}
    >
      {crear ? <Campo etiqueta="Nombre del equipo" valor={nombre} onCambio={setNombre} /> : null}
      <Texto variante="label" tono="secundario">
        {crear ? 'Categoría (opcional)' : 'Categoría'}
      </Texto>
      <View style={estilos.opciones}>
        {CATEGORIAS.map((cat) => (
          <Boton
            key={cat}
            titulo={cat}
            variante={categoria === cat ? 'primario' : 'secundario'}
            onPress={() => setCategoria(categoria === cat && crear ? null : cat)}
          />
        ))}
        {crear ? null : (
          <Boton
            titulo="Sin categoría"
            variante={categoria === null ? 'primario' : 'secundario'}
            onPress={() => setCategoria(null)}
          />
        )}
      </View>
      {error ? (
        <Aviso tipo="error">
          <Texto>{error}</Texto>
        </Aviso>
      ) : null}
      <Boton
        titulo={crear ? 'Crear' : 'Guardar'}
        onPress={() => void guardar()}
        cargando={guardando}
        deshabilitado={!puede}
      />
      <Boton titulo="Cancelar" variante="secundario" onPress={onCerrar} />
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] ?? 8 },
});
