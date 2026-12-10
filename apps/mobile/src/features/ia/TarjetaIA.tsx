// Tarjeta oscura "Análisis con IA" de Resultados. Abrirla nunca gasta cupo: solo lee el análisis
// guardado; generar o actualizar llama al callable cuando el coach lo pide.
import type { CicloRef, RespuestaCiclo } from '@agilelabs/domain';
import { space } from '@agilelabs/tokens';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { Aviso, Boton, Campo, Tarjeta, TemaFijo, Texto, useTema } from '../../ui';
import { HojaConsentimiento } from './HojaConsentimiento';
import { fechaGenerado, ResultadoIA } from './ResultadoIA';
import { useAnalisisIA } from './useAnalisisIA';

interface Props {
  teamId: string;
  ciclo: CicloRef;
  respuestas: RespuestaCiclo[];
  /** Mientras las respuestas cargan no se puede generar. */
  cargando?: boolean;
}

export const textoFaltan = (n: number) => (n === 1 ? 'Falta 1 respuesta' : `Faltan ${n} respuestas`);
export const textoNuevas = (n: number) =>
  n === 1 ? 'Hay 1 respuesta nueva desde este análisis' : `Hay ${n} respuestas nuevas desde este análisis`;

export const TEXTO_AL_DIA = 'El análisis ya está al día.';

export function TarjetaIA({ teamId, ciclo, respuestas, cargando = false }: Props) {
  const ia = useAnalisisIA(teamId, ciclo, respuestas, cargando);
  const [contexto, setContexto] = useState('');
  // El contexto es de un equipo y ciclo: cambiar de cualquiera de los dos lo vacía.
  useEffect(() => setContexto(''), [teamId, ciclo.id]);

  return (
    <>
      <TemaFijo esquema="dark">
        <Cuerpo ia={ia} contexto={contexto} setContexto={setContexto} />
      </TemaFijo>
      <HojaConsentimiento
        visible={ia.pedirConsentimiento}
        onAceptar={() => void ia.aceptarYReintentar()}
        onCerrar={ia.cancelarConsentimiento}
      />
    </>
  );
}

function Cuerpo({
  ia,
  contexto,
  setContexto,
}: {
  ia: ReturnType<typeof useAnalisisIA>;
  contexto: string;
  setContexto: (v: string) => void;
}) {
  const { c } = useTema();
  const { guardado } = ia;
  const fecha = fechaGenerado(guardado?.generadoEn);

  return (
    <Tarjeta style={[estilos.tarjeta, { backgroundColor: c.paper, borderColor: c.line }]}>
      <Texto variante="subtitle" accessibilityRole="header">
        Análisis con IA
      </Texto>

      {ia.cargandoGuardado ? (
        <ActivityIndicator accessibilityLabel="Cargando análisis" color={c.action} />
      ) : guardado ? (
        <>
          {fecha ? (
            <Texto variante="label" tono="secundario">
              {`Generado el ${fecha}`}
            </Texto>
          ) : null}
          {ia.nuevas > 0 ? (
            <Aviso tipo="info">
              <Texto variante="secondary">{textoNuevas(ia.nuevas)}</Texto>
            </Aviso>
          ) : null}
          <ResultadoIA analisis={guardado} />
        </>
      ) : (
        <Texto variante="secondary" tono="secundario">
          Lee los comentarios del equipo y propone 3 acciones. Los comentarios se envían sin nombres a Claude
          (Anthropic) solo cuando tú lo pides.
        </Texto>
      )}

      {ia.error ? (
        <Aviso tipo="error">
          <Texto>{ia.error.mensaje}</Texto>
        </Aviso>
      ) : null}

      <Campo etiqueta="Contexto para la IA (opcional)" valor={contexto} onCambio={setContexto} />

      {ia.faltan > 0 ? (
        <Texto variante="secondary" tono="secundario">
          {textoFaltan(ia.faltan)}
        </Texto>
      ) : null}

      <Boton
        titulo={guardado ? 'Actualizar análisis' : 'Generar análisis'}
        onPress={() => void ia.generar(contexto)}
        deshabilitado={!ia.puedeGenerar || ia.cargandoGuardado}
        cargando={ia.generando}
      />

      {/* La caché solo se usa sin respuestas nuevas: si llega una después, deja de estar al día. */}
      {ia.alDia && ia.nuevas === 0 ? (
        <Texto variante="secondary" tono="secundario">
          {TEXTO_AL_DIA}
        </Texto>
      ) : null}

      {ia.uso && ia.uso.tope !== null ? (
        <Texto variante="label" tono="terciario">
          {`Usaste ${ia.uso.usados} de ${ia.uso.tope} análisis este mes`}
        </Texto>
      ) : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: space[2] ?? 12 },
});
