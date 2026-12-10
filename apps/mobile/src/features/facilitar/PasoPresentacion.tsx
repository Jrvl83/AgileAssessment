// Presentación para pantalla ancha (videollamada compartida, tablet, web, teléfono horizontal):
// tipografía grande y solo ‹ › (y ←/→ en web). Las notas del coach y las acciones quedan en la guía.
import { space } from '@agilelabs/tokens';
import { createContext, useContext, useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Boton, Medidor, Texto, useTema } from '../../ui';
import { etiquetaDimension, type NivelPaso } from './contenidoPaso';
import { Flecha, type PropsPaso } from './PasoGuia';

/** Lado corto a partir del cual se usan los tamaños completos (tablets, escritorio). */
export const LADO_CORTO_COMPLETO = 720;
const ESCALA_MINIMA = 0.5;

/**
 * Factor de la tipografía y el espaciado según el lado corto de la ventana: 1 en tablet o escritorio,
 * menos en un teléfono horizontal (~411 dp de alto) para que la portada quepa.
 */
export function escalaPresentacion(ancho: number, alto: number): number {
  return Math.max(ESCALA_MINIMA, Math.min(1, Math.min(ancho, alto) / LADO_CORTO_COMPLETO));
}

function crearEstilos(f: number) {
  const t = (n: number) => Math.round(n * f);
  return StyleSheet.create({
    centro: {
      flexGrow: 1,
      justifyContent: 'center',
      gap: t(space[4] ?? 24),
      maxWidth: 1100,
      width: '100%',
      alignSelf: 'center',
    },
    antetitulo: { fontSize: Math.max(14, t(18)), lineHeight: Math.max(20, t(24)), letterSpacing: 1, textTransform: 'uppercase' },
    titulo: { fontSize: t(56), lineHeight: t(62) },
    texto: { fontSize: Math.max(16, t(28)), lineHeight: Math.max(24, t(40)) },
    puntaje: { flexDirection: 'row', alignItems: 'center', gap: t(space[4] ?? 24) },
    pct: { fontSize: t(120), lineHeight: t(128) },
    medidor: { transform: [{ scale: Math.max(1, 2 * f) }], transformOrigin: 'left center', paddingVertical: 4 },
  });
}

type Estilos = ReturnType<typeof crearEstilos>;
const EstilosContexto = createContext<Estilos>(crearEstilos(1));

export function PasoPresentacion({ contenido, indice, total, onAnterior, onSiguiente, onSalir, creadas }: PropsPaso) {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const f = escalaPresentacion(width, height);
  const e = useMemo(() => crearEstilos(f), [f]);
  return (
    <View
      style={[
        estilos.raiz,
        {
          backgroundColor: c.paper,
          paddingTop: insets.top + (space[3] ?? 16),
          paddingBottom: insets.bottom + (space[3] ?? 16),
          paddingLeft: insets.left + (space[5] ?? 32),
          paddingRight: insets.right + (space[5] ?? 32),
        },
      ]}
    >
      <View style={estilos.cabecera}>
        <Boton titulo="Salir" variante="secundario" onPress={onSalir} />
      </View>
      {/* Solo el cuerpo se desplaza: Salir y la barra ‹ Paso k de n › quedan fijas. */}
      <ScrollView testID="cuerpo-presentacion" style={estilos.cuerpo} contentContainerStyle={e.centro}>
        <EstilosContexto.Provider value={e}>
          <Contenido contenido={contenido} creadas={creadas} />
        </EstilosContexto.Provider>
      </ScrollView>
      <View style={estilos.pie}>
        <Flecha simbolo="‹" etiqueta="Paso anterior" onPress={onAnterior} deshabilitada={indice === 0} />
        <Texto variante="label" tono="secundario" accessibilityLiveRegion="polite">
          {`Paso ${indice + 1} de ${total}`}
        </Texto>
        <Flecha simbolo="›" etiqueta="Paso siguiente" onPress={onSiguiente} deshabilitada={indice >= total - 1} />
      </View>
    </View>
  );
}

function Contenido({ contenido: k, creadas }: Pick<PropsPaso, 'contenido' | 'creadas'>) {
  const estilos = useContext(EstilosContexto);
  switch (k.tipo) {
    case 'portada':
      return (
        <>
          <Texto variante="label" tono="secundario" style={estilos.antetitulo}>
            {`${k.ciclo} · ${k.fecha}`}
          </Texto>
          <Texto variante="display" style={estilos.titulo}>
            {k.equipo}
          </Texto>
          <Puntaje pct={k.pct} nivel={k.nivel} />
          <Texto variante="subtitle" tono="secundario">
            {k.respuestas}
          </Texto>
        </>
      );
    case 'ia-narrativa':
      return (
        <>
          <Texto variante="label" tono="secundario" style={estilos.antetitulo}>
            Análisis con IA
          </Texto>
          <Texto variante="display" style={estilos.titulo}>
            Contexto del equipo
          </Texto>
          <Texto style={estilos.texto}>{k.texto}</Texto>
        </>
      );
    case 'dimension':
      return (
        <>
          <Texto variante="label" tono="secundario" style={estilos.antetitulo}>
            {k.titulo}
          </Texto>
          <Texto variante="display" style={estilos.titulo}>
            {k.descripcion}
          </Texto>
          <Puntaje pct={k.pct} nivel={k.nivel} />
          {k.preguntas.map((q, i) => (
            <Texto key={i} style={estilos.texto}>{`${i + 1}. ${q}`}</Texto>
          ))}
        </>
      );
    case 'ia-foco':
      return (
        <>
          <Texto variante="label" tono="secundario" style={estilos.antetitulo}>
            Análisis con IA
          </Texto>
          <Texto variante="display" style={estilos.titulo}>
            Foco recomendado
          </Texto>
          {k.items.map((f, i) => (
            <Texto key={i} style={estilos.texto}>{`${f.dimension}: ${f.razon}`}</Texto>
          ))}
        </>
      );
    case 'cierre':
      return (
        <>
          <Texto variante="label" tono="secundario" style={estilos.antetitulo}>
            Cierre de sesión
          </Texto>
          <Texto variante="display" style={estilos.titulo}>
            Compromisos del equipo
          </Texto>
          <Texto style={estilos.texto}>{k.pregunta}</Texto>
          {creadas.length ? (
            <>
              <Texto variante="subtitle" accessibilityRole="header">
                Acciones creadas en esta sesión
              </Texto>
              {creadas.map((a) => (
                <Texto key={a.id} style={estilos.texto}>
                  {a.dimension ? `${a.iniciativa} · ${etiquetaDimension(a.dimension)}` : a.iniciativa}
                </Texto>
              ))}
            </>
          ) : null}
        </>
      );
  }
}

function Puntaje({ pct, nivel }: { pct: number | null; nivel: NivelPaso | null }) {
  const estilos = { ...useContext(EstilosContexto), nivel: estilosFijos.nivel };
  if (pct === null || !nivel) return null;
  return (
    <View style={estilos.puntaje}>
      <Texto variante="display" style={estilos.pct}>{`${pct} %`}</Texto>
      <View style={estilos.nivel}>
        <View style={estilos.medidor}>
          <Medidor paso={nivel.paso} nivel={nivel.etiqueta} />
        </View>
        <Texto variante="subtitle">{nivel.etiqueta}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, gap: space[3] ?? 16 },
  cabecera: { flexDirection: 'row', justifyContent: 'flex-end' },
  cuerpo: { flex: 1 },
  pie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

const estilosFijos = StyleSheet.create({
  nivel: { gap: space[2] ?? 12 },
});
