import * as ScreenOrientation from 'expo-screen-orientation';
import { COACHING_QUESTIONS } from '@agilelabs/domain';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import { contenidoPaso, fechaLarga } from '../../src/features/facilitar/contenidoPaso';
import Facilitar from '../../src/features/facilitar/Facilitar';
import { TemaProvider } from '../../src/ui';
import { dobleDatos, type DobleDatos } from '../data/dobles-datos';

const mockDimensiones = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));

const CICLOS: DocLeido[] = [
  { id: 'c1', datos: { nombre: 'Ciclo 2', activo: true, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } },
];
const CLAVE = 'e1_Ciclo_2';
// Ceremonias 9/12 = 75 %.
const respuesta = (id: string): DocLeido => ({
  id,
  datos: {
    orgId: 'o1',
    equipoId: 'e1',
    cicloId: 'c1',
    scoreTotalPct: 70,
    rol: 'Developer',
    fecha: '2026-12-01T10:00:00Z',
    scoreEventos: 9,
    scoreBacklog: 5,
    scoreDevTeam: 8,
    scoreTransparencia: 10,
    scoreTecnico: 4,
    scoreCliente: 6,
  },
});
const TRES = [respuesta('r1'), respuesta('r2'), respuesta('r3')];
const GUARDADO = {
  narrativa: 'Orión mejoró en ceremonias.',
  focusSesion: [{ dimension: 'eventos', razon: 'Las retros no generan cambios', prioridad: 1 }],
  alertas: ['Brecha en eventos entre roles'],
  generadoEn: '2026-12-05T12:00:00Z',
};

async function montar(
  ancho: number,
  guardado: Record<string, unknown> | null = null,
  ciclos: DocLeido[] = CICLOS,
): Promise<DobleDatos> {
  mockDimensiones.width = ancho;
  const p = dobleDatos({
    equipos: [{ id: 'e1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
    ciclos,
    respuestas: TRES,
  });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: ancho, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
          <Facilitar />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>
  );
  await screen.findByText('Orión');
  await act(async () => p.emitir('analisis_ia', guardado ? [{ id: CLAVE, datos: guardado }] : []));
  return p;
}

const siguiente = () => fireEvent.press(screen.getByRole('button', { name: 'Paso siguiente' }));
const llamadasIA = (p: DobleDatos) =>
  p.escrituras.filter((e) => e.op === 'llamar' && e.col === 'analyzeTeamWithClaude');

describe('Facilitar sesión', () => {
  it('en teléfono es la guía: "+ Acción al plan" y "Paso 1 de 8"', async () => {
    await montar(390);
    expect(screen.getByRole('button', { name: '+ Acción al plan' })).toBeTruthy();
    expect(screen.getByText('Paso 1 de 8')).toBeTruthy();
    expect(screen.getByText('70 %')).toBeTruthy();
    expect(screen.getByText('3 respuestas')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Generar análisis' })).toBeTruthy();
  });

  it('en pantalla ancha es la presentación, sin botón de acción', async () => {
    await montar(1024);
    expect(screen.getByText('Paso 1 de 8')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Acción al plan' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Paso siguiente' })).toBeTruthy();
  });

  it('la dimensión eventos con 75 % muestra las preguntas del tercer grupo', async () => {
    await montar(390);
    await siguiente();
    expect(screen.getByText('Paso 2 de 8')).toBeTruthy();
    expect(screen.getByText('Ceremonias y ritmo del equipo')).toBeTruthy();
    expect(screen.getByText('75 %')).toBeTruthy();
    for (const q of COACHING_QUESTIONS.eventos?.[2] ?? []) expect(screen.getByText(q)).toBeTruthy();
    expect(screen.queryByText(COACHING_QUESTIONS.eventos?.[1]?.[0] ?? '-')).toBeNull();
  });

  it('crear una acción desde eventos la guarda con esa dimensión y aparece en el cierre', async () => {
    const p = await montar(390);
    await siguiente();
    await fireEvent.press(screen.getByRole('button', { name: '+ Acción al plan' }));
    await fireEvent.changeText(screen.getByLabelText('Iniciativa'), 'Retro con datos');
    await fireEvent.press(screen.getByRole('button', { name: 'Agregar' }));
    await waitFor(() =>
      expect(p.escrituras).toContainEqual(
        expect.objectContaining({
          op: 'crear',
          col: 'planes',
          datos: expect.objectContaining({ dimension: 'eventos', ciclo: 'Ciclo 2' }),
        })
      )
    );
    for (let i = 0; i < 6; i++) await siguiente();
    expect(screen.getByText('Paso 8 de 8')).toBeTruthy();
    expect(screen.getByText('Acciones creadas en esta sesión')).toBeTruthy();
    expect(screen.getByText('Retro con datos')).toBeTruthy();
  });

  it('con análisis guardado hay 10 pasos, la portada no ofrece generarlo y la dimensión muestra lo de la IA', async () => {
    await montar(390, GUARDADO);
    expect(screen.getByText('Paso 1 de 10')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Generar análisis' })).toBeNull();
    await siguiente();
    expect(screen.getByText('Orión mejoró en ceremonias.')).toBeTruthy();
    await siguiente();
    expect(screen.getByText('Las retros no generan cambios')).toBeTruthy();
    expect(screen.getByText('Brecha en eventos entre roles')).toBeTruthy();
  });

  it('análisis malformado no rompe la sesión: foco que no es lista y narrativa objeto no agregan pasos', async () => {
    await montar(390, {
      narrativa: { texto: 'objeto' },
      focusSesion: { dimension: 'eventos', razon: 'x', prioridad: 1 },
      alertas: 'Brecha en eventos entre roles',
      generadoEn: '2026-12-05T12:00:00Z',
    });
    expect(screen.getByText('Paso 1 de 8')).toBeTruthy();
    await siguiente();
    expect(screen.getByText('Ceremonias y ritmo del equipo')).toBeTruthy();
    expect(screen.getByText('Brecha en eventos entre roles')).toBeTruthy();
    for (let i = 0; i < 6; i++) await siguiente();
    expect(screen.getByText('Paso 8 de 8')).toBeTruthy();
  });

  it('con el ciclo ya cerrado, la acción creada en la sesión va sin ciclo (como la web)', async () => {
    const p = await montar(390, null, [
      { id: 'c1', datos: { nombre: 'Ciclo 2', activo: false, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } },
    ]);
    await siguiente();
    await fireEvent.press(screen.getByRole('button', { name: '+ Acción al plan' }));
    expect(screen.getByText('Ciclo: sin ciclo')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Iniciativa'), 'Retro con datos');
    await fireEvent.press(screen.getByRole('button', { name: 'Agregar' }));
    await waitFor(() =>
      expect(p.escrituras).toContainEqual(
        expect.objectContaining({ op: 'crear', col: 'planes', datos: expect.objectContaining({ ciclo: '' }) })
      )
    );
  });

  it('desbloquea el giro al montar y vuelve a bloquear en vertical al salir', async () => {
    jest.mocked(ScreenOrientation.unlockAsync).mockClear();
    jest.mocked(ScreenOrientation.lockAsync).mockClear();
    await montar(390);
    expect(ScreenOrientation.unlockAsync).toHaveBeenCalledTimes(1);
    expect(ScreenOrientation.lockAsync).not.toHaveBeenCalled();
    await act(async () => screen.unmount());
    expect(ScreenOrientation.lockAsync).toHaveBeenCalledWith(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  });

  it('teléfono horizontal (915×411): el cuerpo se desplaza y la tipografía se reduce; la barra queda fija', async () => {
    mockDimensiones.height = 411;
    try {
      await montar(915);
      const cuerpo = screen.getByTestId('cuerpo-presentacion');
      const pct = within(cuerpo).getByText('70 %');
      expect(StyleSheet.flatten(pct.props.style).fontSize).toBeLessThanOrEqual(72);
      // La barra ‹ Paso k de n › está fuera del área que se desplaza.
      expect(within(cuerpo).queryByText('Paso 1 de 8')).toBeNull();
      expect(screen.getByText('Paso 1 de 8')).toBeTruthy();
    } finally {
      mockDimensiones.height = 844;
    }
  });

  it('en tablet (1024×768) la presentación conserva los tamaños completos', async () => {
    mockDimensiones.height = 768;
    try {
      await montar(1024);
      const pct = within(screen.getByTestId('cuerpo-presentacion')).getByText('70 %');
      expect(StyleSheet.flatten(pct.props.style).fontSize).toBe(120);
    } finally {
      mockDimensiones.height = 844;
    }
  });

  it('al montar no llama a analyzeTeamWithClaude', async () => {
    const p = await montar(390);
    expect(llamadasIA(p)).toEqual([]);
  });

  it('al montar la presentación con análisis guardado tampoco lo llama', async () => {
    const p = await montar(1024, GUARDADO);
    expect(llamadasIA(p)).toEqual([]);
  });

  it('"Paso anterior" está deshabilitado en la portada', async () => {
    await montar(390);
    expect(screen.getByRole('button', { name: 'Paso anterior' }).props.accessibilityState.disabled).toBe(true);
  });
});

describe('contenidoPaso', () => {
  const base = { equipo: 'Orión', ciclo: 'Ciclo 2', fecha: 'x', stats: null, ia: null };

  it('sin puntaje usa las preguntas del nivel intermedio (como la web)', () => {
    const k = contenidoPaso({ tipo: 'dimension', dimKey: 'backlog' }, base);
    expect(k).toMatchObject({ tipo: 'dimension', pct: null, nivel: null, preguntas: COACHING_QUESTIONS.backlog?.[1] });
  });

  it('la fecha larga es en español (fecha local, sin depender de la zona horaria)', () => {
    expect(fechaLarga(new Date(2026, 11, 9, 12))).toBe('9 de diciembre de 2026');
  });
});
