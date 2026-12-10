import { space } from '@agilelabs/tokens';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDatos } from '../../data/DatosProvider';
import type { Categoria, Equipo } from '../../data/equipos';
import { aErrorApp } from '../../data/errores';
import { Aviso, Boton, Campo, Hoja, Texto } from '../../ui';

export const CATEGORIAS: Categoria[] = ['Software', 'Conocimiento', 'Operaciones', 'Otro'];

export type ModoHojaEquipo = { tipo: 'crear' } | { tipo: 'categoria'; equipo: Equipo };

interface Props {
  /** null = hoja cerrada. */
  modo: ModoHojaEquipo | null;
  ctx: { orgId: string; uid: string };
  onCerrar: () => void;
}

// Hoja para crear un equipo (nombre y categoría opcional) o cambiar su categoría.
// Si la escritura falla, muestra el error y deja la hoja abierta con lo escrito.
export function HojaEquipo({ modo, ctx, onCerrar }: Props) {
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
    if (!modo || !puede) return;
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
