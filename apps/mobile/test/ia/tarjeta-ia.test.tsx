import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { CONSENTIMIENTO_IA } from '@agilelabs/domain';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { DocLeido } from '../../src/data/datos';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import DetalleEquipo from '../../src/features/resultados/DetalleEquipo';
import { TemaProvider } from '../../src/ui';
import { dobleDatos, type DobleDatos } from '../data/dobles-datos';

jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));

const CICLOS: DocLeido[] = [{ id: 'c1', datos: { nombre: 'Ciclo 2', activo: true, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } }];
const CLAVE = 'e1_Ciclo_2';

const respuesta = (id: string, fecha: string): DocLeido => ({
  id,
  datos: {
    orgId: 'o1',
    equipoId: 'e1',
    cicloId: 'c1',
    scoreTotalPct: 60,
    rol: 'Developer',
    fecha,
    scoreEventos: 9,
    scoreBacklog: 5,
    scoreDevTeam: 8,
    scoreTransparencia: 10,
    scoreTecnico: 4,
    scoreCliente: 6,
  },
});
const TRES = [
  respuesta('r1', '2026-12-01T10:00:00Z'),
  respuesta('r2', '2026-12-02T10:00:00Z'),
  respuesta('r3', '2026-12-03T10:00:00Z'),
];

const GUARDADO = {
  resumenEjecutivo: 'El equipo avanza pero el backlog frena.',
  narrativa: 'Orión mejoró en ceremonias.',
  focusSesion: [{ dimension: 'backlog', razon: 'Historias poco claras', prioridad: 1 }],
  agendaSesion: '1. Revisar el backlog',
  sintesisComentarios: { eventos: 'Las dailies se alargan' },
  alertas: ['Brecha entre roles'],
  generadoEn: '2026-12-05T12:00:00Z',
};

async function montar(
  respuestas: DocLeido[],
  guardado: Record<string, unknown> | null,
  antes?: (p: DobleDatos) => void,
): Promise<DobleDatos> {
  const p = dobleDatos({
    equipos: [{ id: 'e1', datos: { nombre: 'Orión', activo: true, ownerId: 'u1', orgId: 'o1' } }],
    ciclos: CICLOS,
    respuestas,
  });
  antes?.(p);
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <TemaProvider>
        <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>
          <DetalleEquipo />
        </DatosProvider>
      </TemaProvider>
    </SafeAreaProvider>,
  );
  await screen.findByText('Análisis con IA');
  await act(async () => p.emitir('analisis_ia', guardado ? [{ id: CLAVE, datos: guardado }] : []));
  return p;
}

const llamadasA = (s: jest.SpyInstance, nombre: string) => s.mock.calls.filter((c) => c[0] === nombre).length;

describe('Tarjeta de análisis con IA', () => {
  it('al montar con guardado no llama al callable y muestra el análisis', async () => {
    let llamar: jest.SpyInstance | undefined;
    await montar(TRES, GUARDADO, (p) => {
      llamar = jest.spyOn(p, 'llamar');
    });
    expect(llamar).toBeDefined();
    expect(llamadasA(llamar!, 'analyzeTeamWithClaude')).toBe(0);
    expect(llamar).not.toHaveBeenCalled();
    expect(screen.getByText('El equipo avanza pero el backlog frena.')).toBeTruthy();
    expect(screen.getByText(/^Generado el .*diciembre.*2026/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Actualizar análisis' })).toBeTruthy();
    expect(screen.queryByText(/respuestas? nuevas? desde este análisis/)).toBeNull();
    // Secciones plegables: abrir Foco de la sesión muestra la dimensión con su etiqueta.
    expect(screen.queryByText('Historias poco claras')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Foco de la sesión' }));
    expect(screen.getByText('Historias poco claras')).toBeTruthy();
    expect(screen.getAllByText('Product Backlog').length).toBeGreaterThan(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Síntesis de comentarios' }));
    expect(screen.getByText('Ceremonias y ritmo del equipo')).toBeTruthy();
    expect(screen.getByText('Las dailies se alargan')).toBeTruthy();
  });

  it('guardado anterior a 2 respuestas avisa "Hay 2 respuestas nuevas"', async () => {
    await montar(
      [...TRES, respuesta('r4', '2026-12-04T10:00:00Z')],
      { ...GUARDADO, generadoEn: '2026-12-02T12:00:00Z' },
    );
    expect(screen.getByText('Hay 2 respuestas nuevas desde este análisis')).toBeTruthy();
  });

  it('una respuesta nueva usa singular', async () => {
    await montar(TRES, { ...GUARDADO, generadoEn: '2026-12-02T12:00:00Z' });
    expect(screen.getByText('Hay 1 respuesta nueva desde este análisis')).toBeTruthy();
  });

  it('con 2 respuestas el botón está deshabilitado y falta 1', async () => {
    const p = await montar(TRES.slice(0, 2), null);
    const boton = screen.getByRole('button', { name: 'Generar análisis' });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Falta 1 respuesta')).toBeTruthy();
    const llamar = jest.spyOn(p, 'llamar');
    await fireEvent.press(boton);
    expect(llamar).not.toHaveBeenCalled();
  });

  it('con 1 respuesta faltan 2', async () => {
    await montar(TRES.slice(0, 1), null);
    expect(screen.getByText('Faltan 2 respuestas')).toBeTruthy();
  });

  it('genera con el nombre y el id del ciclo, muestra el resultado y el uso', async () => {
    const p = await montar(TRES, null);
    const llamar = jest
      .spyOn(p, 'llamar')
      .mockResolvedValue({ data: { ...GUARDADO, resumenEjecutivo: 'Nuevo resumen' }, fromCache: false, uso: { usados: 3, tope: 10 } });
    await fireEvent.changeText(screen.getByLabelText('Contexto para la IA (opcional)'), 'Sprint difícil');
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    expect(llamar).toHaveBeenCalledWith('analyzeTeamWithClaude', {
      teamId: 'e1',
      ciclo: 'Ciclo 2',
      cicloId: 'c1',
      contextoCoach: 'Sprint difícil',
    });
    expect(await screen.findByText('Nuevo resumen')).toBeTruthy();
    expect(screen.getByText('Usaste 3 de 10 análisis este mes')).toBeTruthy();
    // La suscripción vuelve a ser la fuente y no se duplica.
    await act(async () =>
      p.emitir('analisis_ia', [{ id: CLAVE, datos: { ...GUARDADO, resumenEjecutivo: 'Desde Firestore' } }]),
    );
    expect(screen.getByText('Desde Firestore')).toBeTruthy();
    expect(screen.queryByText('Nuevo resumen')).toBeNull();
  });

  it('si la suscripción emite antes de que responda el callable, manda la suscripción', async () => {
    const p = await montar(TRES, null);
    let resolver: (v: unknown) => void = () => {};
    jest.spyOn(p, 'llamar').mockReturnValue(new Promise((r) => (resolver = r)));
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    await act(async () =>
      p.emitir('analisis_ia', [{ id: CLAVE, datos: { ...GUARDADO, resumenEjecutivo: 'Desde Firestore' } }]),
    );
    await act(async () =>
      resolver({ data: { ...GUARDADO, resumenEjecutivo: 'Nuevo resumen' }, fromCache: false, uso: { usados: 2, tope: 10 } }),
    );
    expect(screen.getByText('Desde Firestore')).toBeTruthy();
    expect(screen.queryByText('Nuevo resumen')).toBeNull();
    expect(screen.getByText('Usaste 2 de 10 análisis este mes')).toBeTruthy();
  });

  it('documento malformado no rompe la tarjeta y muestra lo bien formado', async () => {
    await montar(TRES, {
      resumenEjecutivo: 'Resumen válido',
      narrativa: { texto: 'objeto' },
      focusSesion: { dimension: 'backlog' },
      alertas: 'Brecha entre roles',
      sintesisComentarios: { eventos: 3 },
      generadoEn: '2026-12-05T12:00:00Z',
    });
    expect(screen.getByText('Resumen válido')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Narrativa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Foco de la sesión' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Alertas' }));
    expect(screen.getByText('• Brecha entre roles')).toBeTruthy();
  });

  it('si generar devuelve la caché avisa que el análisis ya está al día', async () => {
    const p = await montar(TRES, GUARDADO);
    jest.spyOn(p, 'llamar').mockResolvedValue({ data: GUARDADO, fromCache: true, uso: { usados: 1, tope: 10 } });
    expect(screen.queryByText('El análisis ya está al día.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Actualizar análisis' }));
    expect(await screen.findByText('El análisis ya está al día.')).toBeTruthy();
    // Una respuesta que llega después deja de estar al día.
    await act(async () => p.emitir('respuestas', [...TRES, respuesta('r4', '2026-12-06T10:00:00Z')]));
    expect(await screen.findByText('Hay 1 respuesta nueva desde este análisis')).toBeTruthy();
    expect(screen.queryByText('El análisis ya está al día.')).toBeNull();
  });

  it('un análisis nuevo (no caché) no muestra "ya está al día"', async () => {
    const p = await montar(TRES, null);
    jest.spyOn(p, 'llamar').mockResolvedValue({ data: GUARDADO, fromCache: false, uso: { usados: 1, tope: 10 } });
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    expect(await screen.findByText('Usaste 1 de 10 análisis este mes')).toBeTruthy();
    expect(screen.queryByText('El análisis ya está al día.')).toBeNull();
  });

  it('cambiar de ciclo vacía el contexto para la IA', async () => {
    const p = await montar(TRES, null);
    await fireEvent.changeText(screen.getByLabelText('Contexto para la IA (opcional)'), 'Sprint difícil');
    expect(screen.getByLabelText('Contexto para la IA (opcional)').props.value).toBe('Sprint difícil');
    await act(async () =>
      p.emitir('ciclos', [
        { id: 'c1', datos: { nombre: 'Ciclo 2', activo: false, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } },
        { id: 'c2', datos: { nombre: 'Ciclo 3', activo: true, ownerId: 'u1', orgId: 'o1', creadoEn: 300 } },
      ]),
    );
    await act(async () =>
      p.emitir(
        'respuestas',
        TRES.map((r) => ({ id: `${r.id}b`, datos: { ...r.datos, cicloId: 'c2' } })),
      ),
    );
    expect((await screen.findByLabelText('Contexto para la IA (opcional)')).props.value).toBe('');
  });

  it('sin ciclo abierto, la acción nueva del Plan va sin ciclo (como la web)', async () => {
    await montar(TRES, null, (p) =>
      p.emitir('ciclos', [{ id: 'c1', datos: { nombre: 'Ciclo 2', activo: false, ownerId: 'u1', orgId: 'o1', creadoEn: 200 } }]),
    );
    await fireEvent.press(screen.getByRole('tab', { name: 'Plan' }));
    await fireEvent.press(await screen.findByRole('button', { name: '+ Acción' }));
    expect(await screen.findByText('Ciclo: sin ciclo')).toBeTruthy();
  });

  it('sin tope no muestra el uso', async () => {
    const p = await montar(TRES, null);
    jest.spyOn(p, 'llamar').mockResolvedValue({ data: GUARDADO, fromCache: false, uso: { usados: 3, tope: null } });
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    expect(await screen.findByText('El equipo avanza pero el backlog frena.')).toBeTruthy();
    expect(screen.queryByText(/^Usaste/)).toBeNull();
  });

  it('consentimiento: aceptar llama activarIA y reintenta una vez', async () => {
    const p = await montar(TRES, null);
    const llamar = jest.spyOn(p, 'llamar');
    llamar
      .mockRejectedValueOnce({ code: 'functions/failed-precondition', message: 'Falta consentimiento', details: { motivo: 'consentimiento-ia' } })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ data: GUARDADO, fromCache: false, uso: { usados: 1, tope: 10 } });
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    // Mismo texto que la web (dominio), con la versión y el aviso de que activa la IA de la org.
    expect(await screen.findByText('Antes de activar la IA')).toBeTruthy();
    for (const punto of CONSENTIMIENTO_IA.puntos) {
      expect(screen.getByText(`${punto.etiqueta}: ${punto.texto}`)).toBeTruthy();
    }
    expect(screen.getByText(/a Anthropic, proveedor del modelo Claude/)).toBeTruthy();
    expect(
      screen.getByText('Al continuar aceptas este uso, versión 2026-12-03. Puedes desactivar la IA cuando quieras.'),
    ).toBeTruthy();
    expect(screen.getByText('Al aceptar se activa el análisis con IA para tu organización.')).toBeTruthy();
    expect(llamadasA(llamar, 'activarIA')).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Acepto y activar' }));
    expect(await screen.findByText('Usaste 1 de 10 análisis este mes')).toBeTruthy();
    expect(llamar).toHaveBeenCalledWith('activarIA', { activar: true, versionConsentimiento: '2026-12-03' });
    expect(llamadasA(llamar, 'activarIA')).toBe(1);
    expect(llamadasA(llamar, 'analyzeTeamWithClaude')).toBe(2);
  });

  it('consentimiento: "Ahora no" cierra sin activarIA ni reintento', async () => {
    const p = await montar(TRES, null);
    const llamar = jest.spyOn(p, 'llamar');
    llamar.mockRejectedValueOnce({
      code: 'functions/failed-precondition',
      message: 'Falta consentimiento',
      details: { motivo: 'consentimiento-ia' },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Ahora no' }));
    expect(screen.queryByRole('button', { name: 'Acepto y activar' })).toBeNull();
    expect(llamadasA(llamar, 'activarIA')).toBe(0);
    expect(llamadasA(llamar, 'analyzeTeamWithClaude')).toBe(1);
  });

  it('consentimiento: doble toque en "Acepto y activar" llama activarIA una vez', async () => {
    const p = await montar(TRES, null);
    const llamar = jest.spyOn(p, 'llamar');
    let activar: (v: unknown) => void = () => {};
    llamar
      .mockRejectedValueOnce({ code: 'functions/failed-precondition', message: 'x', details: { motivo: 'consentimiento-ia' } })
      .mockReturnValueOnce(new Promise((r) => (activar = r)))
      .mockResolvedValueOnce({ data: GUARDADO, fromCache: false, uso: { usados: 1, tope: 10 } });
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    const aceptar = await screen.findByRole('button', { name: 'Acepto y activar' });
    await act(async () => {
      fireEvent.press(aceptar);
      fireEvent.press(aceptar);
    });
    await act(async () => activar({}));
    expect(await screen.findByText('Usaste 1 de 10 análisis este mes')).toBeTruthy();
    expect(llamadasA(llamar, 'activarIA')).toBe(1);
    expect(llamadasA(llamar, 'analyzeTeamWithClaude')).toBe(2);
  });

  it('cupo-ia muestra el mensaje', async () => {
    const p = await montar(TRES, null);
    jest.spyOn(p, 'llamar').mockRejectedValue({ code: 'functions/resource-exhausted', message: 'x' });
    await fireEvent.press(screen.getByRole('button', { name: 'Generar análisis' }));
    expect(await screen.findByText('Usaste todos los análisis de IA de este mes.')).toBeTruthy();
  });
});
