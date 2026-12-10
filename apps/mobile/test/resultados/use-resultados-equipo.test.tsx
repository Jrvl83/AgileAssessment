import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import { useResultadosEquipo } from '../../src/features/resultados/useResultadosEquipo';
import { dobleDatos } from '../data/dobles-datos';

let mockSesion: { estado: string; contexto: { orgId: string; uid: string } | null } = { estado: 'cargando', contexto: null };
jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => mockSesion,
}));

const envoltorio = ({ children }: { children: ReactNode }) => (
  <DatosProvider datos={crearDatos(dobleDatos({ respuestas: [] }), 'https://x.web.app')}>{children}</DatosProvider>
);
const CICLO = { id: 'c1', nombre: 'Ciclo 1' };

describe('useResultadosEquipo', () => {
  it('sin orgId sigue cargando en vez de un falso estado vacío', async () => {
    mockSesion = { estado: 'cargando', contexto: null };
    const { result } = await renderHook(() => useResultadosEquipo('e1', CICLO), { wrapper: envoltorio });
    expect(result.current.cargando).toBe(true);
  });

  it('sin equipoId sigue cargando', async () => {
    mockSesion = { estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } };
    const { result } = await renderHook(() => useResultadosEquipo('', CICLO), { wrapper: envoltorio });
    expect(result.current.cargando).toBe(true);
  });

  it('con orgId y equipoId deja de cargar al recibir datos', async () => {
    mockSesion = { estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } };
    const { result } = await renderHook(() => useResultadosEquipo('e1', CICLO), { wrapper: envoltorio });
    expect(result.current.cargando).toBe(false);
    expect(result.current.respuestas).toEqual([]);
  });
});
