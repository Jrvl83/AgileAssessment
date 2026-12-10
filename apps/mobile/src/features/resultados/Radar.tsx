// Radar de seis dimensiones (SVG propio): 4 anillos (25/50/75/100 %), ejes desde arriba en
// sentido horario y el polígono del equipo. Decorativo por dentro; la etiqueta la lleva el contenedor.
import { levels } from '@agilelabs/tokens';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Text as SvgText } from 'react-native-svg';
import { useTema } from '../../ui';

interface Props {
  /** Porcentajes 0..100, en el orden de `etiquetas`. */
  valores: number[];
  etiquetas: string[];
  /** Ancho máximo en px; por debajo se adapta al ancho disponible. */
  tamano?: number;
}

const CX = 130;
const CY = 130;
const R = 100;
const R_ETIQUETA = 114;
const ANILLOS = [0.25, 0.5, 0.75, 1];
// Margen lateral para que quepan etiquetas largas ("Product Backlog").
const CAJA = { x: -70, y: 0, ancho: 400, alto: 262 };

const acotar = (v: number) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0);
const fmt = (n: number) => +n.toFixed(2);

function punto(i: number, n: number, radio: number): [number, number] {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
  return [fmt(CX + radio * Math.cos(a)), fmt(CY + radio * Math.sin(a))];
}

const puntos = (ps: [number, number][]) => ps.map(([x, y]) => `${x},${y}`).join(' ');

export function etiquetaRadar(valores: number[], etiquetas: string[]): string {
  const partes = etiquetas.map((e, i) => `${e} ${Math.round(acotar(valores[i] ?? 0))} %`);
  return `Radar de seis dimensiones: ${partes.join(', ')}`;
}

export function Radar({ valores, etiquetas, tamano = 320 }: Props) {
  const { c, esquema } = useTema();
  const n = Math.max(etiquetas.length, 3);
  const ejes = Array.from({ length: n }, (_, i) => i);
  const datos = ejes.map((i) => punto(i, n, (R * acotar(valores[i] ?? 0)) / 100));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={etiquetaRadar(valores, etiquetas)}
      style={{ alignSelf: 'center', width: '100%', maxWidth: tamano, aspectRatio: CAJA.ancho / CAJA.alto }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`${CAJA.x} ${CAJA.y} ${CAJA.ancho} ${CAJA.alto}`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <G fill="none" stroke={c.line} strokeWidth={1}>
          {ANILLOS.map((f) => (
            <Polygon key={f} points={puntos(ejes.map((i) => punto(i, n, R * f)))} />
          ))}
          <Path
            d={ejes
              .map((i) => {
                const [x, y] = punto(i, n, R);
                return `M${CX} ${CY}L${x} ${y}`;
              })
              .join('')}
          />
        </G>
        <Polygon
          points={puntos(datos)}
          fill={levels[esquema][2]}
          fillOpacity={0.16}
          stroke={c.dataLine}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <G fill={c.dataLine} stroke={c.card} strokeWidth={2}>
          {datos.map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={5} />
          ))}
        </G>
        <G fill={c.ink2} fontSize={12}>
          {ejes.map((i) => {
            const [x, y] = punto(i, n, R_ETIQUETA);
            const cos = x - CX;
            const ancla = Math.abs(cos) < 1 ? 'middle' : cos > 0 ? 'start' : 'end';
            const dy = y < CY - 1 ? 0 : y > CY + 1 ? 10 : 4;
            return (
              <SvgText key={i} x={x} y={fmt(y + dy)} textAnchor={ancla}>
                {etiquetas[i] ?? ''}
              </SvgText>
            );
          })}
        </G>
      </Svg>
    </View>
  );
}
