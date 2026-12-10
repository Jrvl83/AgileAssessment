// Iconos de trazo simple (SVG). Decorativos: la etiqueta de accesibilidad la lleva el botón.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

interface Props {
  color: string;
  tam?: number;
}

export function IconoQr({ color, tam = 22 }: Props) {
  return (
    <Svg
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect x={3} y={3} width={7} height={7} rx={1} />
      <Rect x={14} y={3} width={7} height={7} rx={1} />
      <Rect x={3} y={14} width={7} height={7} rx={1} />
      <Path d="M14 14h3v3h-3zM20 14v1M14 20h1M18 20h3v1" />
    </Svg>
  );
}

export function IconoMas({ color, tam = 22 }: Props) {
  return (
    <Svg
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill={color}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Circle cx={5} cy={12} r={2} />
      <Circle cx={12} cy={12} r={2} />
      <Circle cx={19} cy={12} r={2} />
    </Svg>
  );
}
