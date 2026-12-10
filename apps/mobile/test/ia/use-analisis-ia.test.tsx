import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import { useAnalisisIA } from '../../src/features/ia/useAnalisisIA';
import { dobleDatos } from '../data/dobles-datos';

jest.mock('../../src/features/cuenta/SesionProvider', () => ({
  useSesion: () => ({ estado: 'lista', contexto: { orgId: 'o1', uid: 'u1' } }),
}));

const CICLO = { id: 'c1', nombre: 'Ciclo 1' };
const TRES = [{ cicloId: 'c1' }, { cicloId: 'c1' }, { cicloId: 'c1' }];

describe('useAnalisisIA', () => {
  it('mientras cargan las respuestas no se puede generar ni llama al callable', async () => {
    const p = dobleDatos();
    const llamar = jest.spyOn(p, 'llamar');
    const envoltorio = ({ children }: { children: ReactNode }) => (
      <DatosProvider datos={crearDatos(p, 'https://x.web.app')}>{children}</DatosProvider>
    );
    const { result } = await renderHook(() => useAnalisisIA('e1', CICLO, TRES, true), { wrapper: envoltorio });
    expect(result.current.puedeGenerar).toBe(false);
    await act(async () => result.current.generar());
    expect(llamar).not.toHaveBeenCalled();
  });
});
