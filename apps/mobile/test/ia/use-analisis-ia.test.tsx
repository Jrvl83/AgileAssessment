import type { CicloRef } from '@agilelabs/domain';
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

  it('una sola suscripción por equipo: cambiar de ciclo elige otro documento sin volver a suscribirse', async () => {
    const p = dobleDatos();
    const escuchar = jest.spyOn(p, 'escuchar');
    const datos = crearDatos(p, 'https://x.web.app');
    const envoltorio = ({ children }: { children: ReactNode }) => <DatosProvider datos={datos}>{children}</DatosProvider>;
    const { result, rerender } = await renderHook(({ ciclo }: { ciclo: CicloRef }) => useAnalisisIA('e1', ciclo, TRES), {
      wrapper: envoltorio,
      initialProps: { ciclo: CICLO },
    });
    await act(async () =>
      p.emitir('analisis_ia', [
        { id: 'e1_Ciclo_1', datos: { narrativa: 'Uno' } },
        { id: 'e1_Ciclo_2', datos: { narrativa: 'Dos' } },
      ]),
    );
    expect(result.current.guardado).toEqual({ narrativa: 'Uno' });
    await rerender({ ciclo: { id: 'c2', nombre: 'Ciclo 2' } });
    expect(result.current.guardado).toEqual({ narrativa: 'Dos' });
    await rerender({ ciclo: { id: 'c3', nombre: 'Ciclo 3' } });
    expect(result.current.guardado).toBeNull();
    expect(escuchar.mock.calls.filter((c) => c[0] === 'analisis_ia')).toHaveLength(1);
  });
});
