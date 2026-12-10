// Análisis guardado, en secciones plegables: resumen, narrativa, foco, agenda, síntesis y alertas.
import { DIMS, SECTIONS } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { AnalisisIA } from '../../data/ia';
import { Texto, useTema } from '../../ui';

/** "5 de diciembre de 2026"; null si la fecha no es válida. */
export function fechaGenerado(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

const etiquetaDimension = (key: string) => DIMS.find((d) => d.key === key)?.label ?? key;

function Seccion({ titulo, inicial = false, children }: { titulo: string; inicial?: boolean; children: ReactNode }) {
  const { c } = useTema();
  const [abierta, setAbierta] = useState(inicial);
  return (
    <View style={[estilos.seccion, { borderTopColor: c.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={titulo}
        accessibilityState={{ expanded: abierta }}
        onPress={() => setAbierta((a) => !a)}
        style={({ pressed }) => [estilos.cabecera, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Texto variante="label">{titulo}</Texto>
        <Texto variante="label" tono="secundario" importantForAccessibility="no" accessibilityElementsHidden>
          {abierta ? '−' : '+'}
        </Texto>
      </Pressable>
      {abierta ? <View style={estilos.cuerpo}>{children}</View> : null}
    </View>
  );
}

export function ResultadoIA({ analisis }: { analisis: AnalisisIA }) {
  const foco = [...(analisis.focusSesion ?? [])].sort((a, b) => a.prioridad - b.prioridad);
  const sintesis = analisis.sintesisComentarios ?? {};
  const sintesisOrdenada = [
    ...SECTIONS.filter((s) => sintesis[s.id]).map((s) => ({ id: s.id, titulo: s.title, texto: sintesis[s.id] ?? '' })),
    ...Object.keys(sintesis)
      .filter((id) => !SECTIONS.some((s) => s.id === id) && sintesis[id])
      .map((id) => ({ id, titulo: id, texto: sintesis[id] ?? '' })),
  ];
  const alertas = analisis.alertas ?? [];

  return (
    <View>
      {analisis.resumenEjecutivo ? (
        <Seccion titulo="Resumen" inicial>
          <Texto variante="secondary">{analisis.resumenEjecutivo}</Texto>
        </Seccion>
      ) : null}
      {analisis.narrativa ? (
        <Seccion titulo="Narrativa" inicial={!analisis.resumenEjecutivo}>
          <Texto variante="secondary">{analisis.narrativa}</Texto>
        </Seccion>
      ) : null}
      {foco.length ? (
        <Seccion titulo="Foco de la sesión">
          {foco.map((f) => (
            <View key={`${f.dimension}-${f.prioridad}`} style={estilos.item}>
              <Texto variante="label">{etiquetaDimension(f.dimension)}</Texto>
              <Texto variante="secondary" tono="secundario">
                {f.razon}
              </Texto>
            </View>
          ))}
        </Seccion>
      ) : null}
      {analisis.agendaSesion ? (
        <Seccion titulo="Agenda de la sesión">
          <Texto variante="secondary">{analisis.agendaSesion}</Texto>
        </Seccion>
      ) : null}
      {sintesisOrdenada.length ? (
        <Seccion titulo="Síntesis de comentarios">
          {sintesisOrdenada.map((s) => (
            <View key={s.id} style={estilos.item}>
              <Texto variante="label">{s.titulo}</Texto>
              <Texto variante="secondary" tono="secundario">
                {s.texto}
              </Texto>
            </View>
          ))}
        </Seccion>
      ) : null}
      {alertas.length ? (
        <Seccion titulo="Alertas">
          {alertas.map((a, i) => (
            <Texto key={i} variante="secondary">{`• ${a}`}</Texto>
          ))}
        </Seccion>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { borderTopWidth: 1 },
  cabecera: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[1] ?? 8,
  },
  cuerpo: { gap: space[1] ?? 8, paddingBottom: space[2] ?? 12 },
  item: { gap: 2 },
});
