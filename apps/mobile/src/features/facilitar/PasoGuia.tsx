// Guía del coach en el teléfono: datos del paso, preguntas de coaching, lo que dice la IA y un botón
// fijo "+ Acción al plan". Se avanza deslizando o con ‹ ›.
import { radius, space } from '@agilelabs/tokens';
import { useEffect, useMemo, useRef } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Aviso, Boton, Medidor, Pantalla, Tarjeta, Texto, useTema } from '../../ui';
import type { EstadoAnalisisIA } from '../ia/useAnalisisIA';
import type { AccionCreada } from '../plan/HojaAccion';
import { textoFaltan } from '../ia/TarjetaIA';
import { etiquetaDimension, type ContenidoPaso } from './contenidoPaso';

export interface PropsPaso {
  contenido: ContenidoPaso;
  indice: number;
  total: number;
  onAnterior: () => void;
  onSiguiente: () => void;
  onSalir: () => void;
  creadas: AccionCreada[];
}

interface Props extends PropsPaso {
  ia: EstadoAnalisisIA;
  /** Abre la hoja de acción con la dimensión del paso (si la hay). */
  onAccion: (dimension?: string) => void;
}

/** Desplazamiento horizontal mínimo para tomar el gesto (lo vertical sigue siendo scroll). */
const UMBRAL = 24;

export function PasoGuia({ contenido, indice, total, onAnterior, onSiguiente, onSalir, creadas, ia, onAccion }: Props) {
  // Último par de callbacks: el PanResponder se crea una vez.
  const nav = useRef({ onAnterior, onSiguiente });
  useEffect(() => {
    nav.current = { onAnterior, onSiguiente };
  }, [onAnterior, onSiguiente]);
  const gesto = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > UMBRAL && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -UMBRAL) nav.current.onSiguiente();
          else if (g.dx > UMBRAL) nav.current.onAnterior();
        },
      }),
    []
  );
  const dimension = contenido.tipo === 'dimension' ? contenido.dimKey : undefined;

  return (
    <Pantalla scroll={false}>
      <View style={estilos.cabecera}>
        <Boton titulo="Salir" variante="secundario" onPress={onSalir} />
        <Texto variante="label" tono="secundario" accessibilityLiveRegion="polite">
          {`Paso ${indice + 1} de ${total}`}
        </Texto>
      </View>

      <View style={estilos.cuerpo} {...gesto.panHandlers}>
        <ScrollView contentContainerStyle={estilos.scroll} keyboardShouldPersistTaps="handled">
          <Contenido contenido={contenido} creadas={creadas} ia={ia} onAccion={onAccion} />
        </ScrollView>
      </View>

      <View style={estilos.pie}>
        <Flecha simbolo="‹" etiqueta="Paso anterior" onPress={onAnterior} deshabilitada={indice === 0} />
        <View style={estilos.accion}>
          <Boton titulo="+ Acción al plan" onPress={() => onAccion(dimension)} />
        </View>
        <Flecha simbolo="›" etiqueta="Paso siguiente" onPress={onSiguiente} deshabilitada={indice >= total - 1} />
      </View>
    </Pantalla>
  );
}

function Contenido({
  contenido: k,
  creadas: hechas,
  ia: an,
  onAccion: agregar,
}: Pick<Props, 'contenido' | 'creadas' | 'ia' | 'onAccion'>) {
  const { c } = useTema();
  switch (k.tipo) {
    case 'portada':
      return (
        <>
          <Texto variante="title">{k.equipo}</Texto>
          <Texto variante="secondary" tono="secundario">{`${k.ciclo} · ${k.fecha}`}</Texto>
          {k.pct !== null && k.nivel ? (
            <View style={estilos.fila}>
              <Texto variante="display">{`${k.pct} %`}</Texto>
              <View style={estilos.nivel}>
                <Medidor paso={k.nivel.paso} nivel={k.nivel.etiqueta} />
                <Texto variante="label">{k.nivel.etiqueta}</Texto>
              </View>
            </View>
          ) : (
            <Texto variante="secondary" tono="secundario">
              Aún no hay respuestas en este ciclo.
            </Texto>
          )}
          <Texto variante="secondary" tono="secundario">
            {k.respuestas}
          </Texto>
          {!an.guardado && !an.cargandoGuardado ? (
            <Tarjeta>
              <Texto variante="label">Análisis con IA</Texto>
              <Texto variante="secondary" tono="secundario">
                Suma contexto, foco y alertas por dimensión a la sesión. Los comentarios se envían sin nombres a Claude
                (Anthropic) solo cuando tú lo pides.
              </Texto>
              {an.faltan > 0 ? (
                <Texto variante="secondary" tono="secundario">
                  {textoFaltan(an.faltan)}
                </Texto>
              ) : null}
              {an.error ? (
                <Aviso tipo="error">
                  <Texto>{an.error.mensaje}</Texto>
                </Aviso>
              ) : null}
              <Boton
                titulo="Generar análisis"
                variante="secundario"
                onPress={() => void an.generar()}
                deshabilitado={!an.puedeGenerar}
                cargando={an.generando}
              />
            </Tarjeta>
          ) : null}
        </>
      );
    case 'ia-narrativa':
      return (
        <>
          <Texto variante="label" tono="secundario">
            Análisis con IA
          </Texto>
          <Texto variante="title">Contexto del equipo</Texto>
          <Texto>{k.texto}</Texto>
          <Texto variante="secondary" tono="secundario">
            Pregunta: ¿esto resuena con el equipo? ¿Hay algo que matizarías?
          </Texto>
        </>
      );
    case 'dimension':
      return (
        <>
          <Texto variante="title">{k.titulo}</Texto>
          <Texto variante="secondary" tono="secundario">
            {k.descripcion}
          </Texto>
          {k.pct !== null && k.nivel ? (
            <View style={estilos.fila}>
              <Texto variante="display">{`${k.pct} %`}</Texto>
              <View style={estilos.nivel}>
                <Medidor paso={k.nivel.paso} nivel={k.nivel.etiqueta} />
                <Texto variante="label">{k.nivel.etiqueta}</Texto>
              </View>
            </View>
          ) : (
            <Texto variante="secondary" tono="secundario">
              Sin puntaje en este ciclo.
            </Texto>
          )}
          <Tarjeta>
            <Texto variante="label">Preguntas de coaching</Texto>
            {k.preguntas.map((q, i) => (
              <View key={i} style={estilos.pregunta}>
                <Texto variante="label" color={c.action}>{`P${i + 1}`}</Texto>
                <Texto variante="secondary" style={estilos.flex}>
                  {q}
                </Texto>
              </View>
            ))}
            <Texto variante="label" tono="terciario">
              Elige 1 o 2 según la energía del equipo.
            </Texto>
          </Tarjeta>
          {k.foco.length || k.alertas.length || k.sintesis ? (
            <Tarjeta>
              <Texto variante="label">Lo que dice la IA</Texto>
              {k.foco.map((f, i) => (
                <Texto key={`f${i}`} variante="secondary">
                  {f}
                </Texto>
              ))}
              {k.alertas.map((a, i) => (
                <Texto key={`a${i}`} variante="secondary">
                  {a}
                </Texto>
              ))}
              {k.sintesis ? (
                <Texto variante="secondary" tono="secundario">
                  {k.sintesis}
                </Texto>
              ) : null}
            </Tarjeta>
          ) : null}
        </>
      );
    case 'ia-foco':
      return (
        <>
          <Texto variante="label" tono="secundario">
            Análisis con IA
          </Texto>
          <Texto variante="title">Foco recomendado</Texto>
          {k.items.map((f, i) => (
            <View key={i} style={estilos.item}>
              <Texto variante="label">{f.dimension}</Texto>
              <Texto variante="secondary">{f.razon}</Texto>
            </View>
          ))}
          <Texto variante="secondary" tono="secundario">
            Invita al equipo a validar o cuestionar la recomendación.
          </Texto>
        </>
      );
    case 'cierre':
      return (
        <>
          <Texto variante="label" tono="secundario">
            Cierre de sesión
          </Texto>
          <Texto variante="title">Compromisos del equipo</Texto>
          <Texto>{k.pregunta}</Texto>
          <Texto variante="subtitle" accessibilityRole="header">
            Acciones creadas en esta sesión
          </Texto>
          {hechas.length ? (
            hechas.map((a) => (
              <View key={a.id} style={estilos.item}>
                <Texto variante="secondary">{a.iniciativa}</Texto>
                <Texto variante="label" tono="secundario">
                  {[
                    a.responsable || 'Sin responsable',
                    a.fechaObjetivo,
                    a.dimension ? etiquetaDimension(a.dimension) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Texto>
              </View>
            ))
          ) : (
            <Texto variante="secondary" tono="secundario">
              Todavía no agregaste acciones.
            </Texto>
          )}
          <Boton titulo="Agregar acción" variante="secundario" onPress={() => agregar()} />
        </>
      );
  }
}

function Flecha({
  simbolo,
  etiqueta,
  onPress,
  deshabilitada,
}: {
  simbolo: string;
  etiqueta: string;
  onPress: () => void;
  deshabilitada: boolean;
}) {
  const { c } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitada }}
      disabled={deshabilitada}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.flecha,
        { borderColor: c.line, opacity: deshabilitada ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Texto variante="subtitle">{simbolo}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cuerpo: { flex: 1 },
  scroll: { gap: space[2] ?? 12, paddingBottom: space[3] ?? 16 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: space[2] ?? 12 },
  nivel: { gap: 4 },
  pregunta: { flexDirection: 'row', gap: space[1] ?? 8 },
  flex: { flex: 1 },
  item: { gap: 2 },
  pie: { flexDirection: 'row', alignItems: 'center', gap: space[1] ?? 8 },
  accion: { flex: 1 },
  flecha: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.control,
  },
});

export { Flecha };
