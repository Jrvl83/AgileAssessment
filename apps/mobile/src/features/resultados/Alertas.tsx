// Alertas del ciclo: brechas de percepción entre roles y preguntas con opiniones divididas.
import type { Brecha, PreguntaPolarizada } from '@agilelabs/domain';
import { Tarjeta, Texto, useTema } from '../../ui';

interface Props {
  brechas: Brecha[];
  polarizadas: PreguntaPolarizada[];
}

export function Alertas({ brechas, polarizadas }: Props) {
  const { c } = useTema();
  if (!brechas.length && !polarizadas.length) return null;
  return (
    <Tarjeta style={{ borderColor: c.onActionSoft }}>
      <Texto variante="subtitle">Alertas</Texto>
      {brechas.map((b) => (
        <Texto key={b.dimKey} variante="secondary">
          {`Los ${b.roleHigh} ven ${b.dimLabel} en ${b.pctHigh} % y los ${b.roleLow} en ${b.pctLow} %`}
        </Texto>
      ))}
      {polarizadas.map((p) => (
        <Texto key={p.clave} variante="secondary">{`Opiniones divididas: ${p.texto}`}</Texto>
      ))}
    </Tarjeta>
  );
}
