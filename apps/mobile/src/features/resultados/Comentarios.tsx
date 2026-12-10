// Comentarios abiertos del equipo, agrupados por sección y con el rol de quien escribe.
import type { GrupoComentarios } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { StyleSheet, View } from 'react-native';
import { Tarjeta, Texto, useTema } from '../../ui';

export function Comentarios({ grupos }: { grupos: GrupoComentarios[] }) {
  const { c } = useTema();
  if (!grupos.length) return null;
  return (
    <Tarjeta style={estilos.tarjeta}>
      <Texto variante="subtitle">Comentarios</Texto>
      {grupos.map((g) => (
        <View key={g.secId} style={estilos.grupo}>
          <Texto variante="label" tono="secundario">
            {g.secTitle}
          </Texto>
          {g.comentarios.map((x, i) => (
            <View key={i} style={[estilos.comentario, { borderLeftColor: c.line }]}>
              <Texto variante="secondary">{`“${x.texto}”`}</Texto>
              {x.rol ? (
                <Texto variante="label" tono="terciario">
                  {`— ${x.rol}`}
                </Texto>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: space[2] ?? 12 },
  grupo: { gap: space[1] ?? 8 },
  comentario: { borderLeftWidth: 2, paddingLeft: space[1] ?? 8, gap: 2 },
});
