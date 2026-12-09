// Fuente única de tokens de diseño AgileLabs (web y futura app Expo).
// Valores definidos en docs/superpowers/specs/2026-12-02-sistema-diseno-agilelabs-design.md.
// Tras cambiar algo aquí: `npm run tokens` para regenerar shared/tokens.css.

export const color = {
  light: {
    ink: '#15171F',
    ink2: '#4A4F5E',
    ink3: '#6B7080',
    paper: '#F7F6F2',
    card: '#FFFFFF',
    line: '#E4E2DB',
    track: '#ECEAE4',
    action: '#C2441E',
    onAction: '#FFFFFF',
    actionSoft: '#FBE7DF',
    onActionSoft: '#9A3417',
    dataLine: '#1F7A6C',
    dataSoft: '#E6F3F0',
    dataStrong: '#0E5E54',
    prev: '#6B7080',
  },
  dark: {
    ink: '#F3F2EE',
    ink2: '#C3C7D1',
    ink3: '#A9AEBB',
    paper: '#14161D',
    card: '#1E2029',
    line: '#2E313C',
    track: '#2A2D38',
    action: '#F08A63',
    onAction: '#15171F',
    actionSoft: '#3A2620',
    onActionSoft: '#F4A787',
    dataLine: '#4FB9A6',
    dataSoft: '#1D3532',
    dataStrong: '#9FE3D6',
    prev: '#A9AEBB',
  },
};

// Índice 0 = Inicial … 3 = Avanzado.
export const levels = {
  light: ['#D3EDE8', '#8CCFC2', '#2F9C8B', '#0E5E54'],
  dark: ['#1F4D47', '#2E8576', '#4FB9A6', '#9FE3D6'],
};

// Paleta categórica (orden fijo, validada para daltonismo). Nunca incluye el coral de acción.
export const series = {
  light: ['#00B894', '#6A4CE2', '#F2A600', '#257DE0', '#EE7FAC', '#008A17'],
  dark: ['#00A888', '#9887EF', '#D28E05', '#338CED', '#E24D8B', '#0AAC23'],
};

export const font = {
  display: "'Space Grotesk', system-ui, sans-serif",
  body: 'Inter, system-ui, sans-serif',
};

// [tamaño, interlineado] en px.
export const type = {
  display: [40, 44],
  title: [28, 32],
  subtitle: [20, 26],
  body: [17, 26],
  secondary: [15, 22],
  label: [13, 18],
};

export const space = [4, 8, 12, 16, 24, 32, 48];

export const radius = { control: 10, card: 16, pill: 999 };

export type Tema = 'light' | 'dark';
export type PaletaColor = typeof color.light;
