import { act, renderHook } from '@testing-library/react-native';
import { ErrorApp } from '../../src/data/errores';
import { useEnVivo } from '../../src/data/vivo';
import { dobleDatos } from './dobles-datos';

const sus = (p: ReturnType<typeof dobleDatos>) => (cb: (v: string[]) => void, err: (e: ErrorApp) => void) =>
  p.escuchar('c', [], (docs) => cb(docs.map((d) => d.id)), (e) => err(e as ErrorApp));

describe('useEnVivo', () => {
  it('cargando hasta el primer valor y actualiza al emitir de nuevo', async () => {
    const p = dobleDatos();
    const { result } = await renderHook(() => useEnVivo(sus(p), []));
    expect(result.current).toMatchObject({ cargando: true, datos: undefined, error: null });
    await act(async () => p.emitir('c', [{ id: 'a', datos: {} }]));
    expect(result.current).toMatchObject({ cargando: false, datos: ['a'] });
    await act(async () => p.emitir('c', [{ id: 'a', datos: {} }, { id: 'b', datos: {} }]));
    expect(result.current.datos).toEqual(['a', 'b']);
  });

  it('traduce el error a ErrorApp en español', async () => {
    const p = dobleDatos();
    const { result } = await renderHook(() =>
      useEnVivo<string[]>((cb, err) => p.escuchar('c', [], () => cb([]), (e) => err(e as ErrorApp)), []),
    );
    await act(async () => p.fallar(Object.assign(new Error('x'), { code: 'permission-denied' })));
    expect(result.current.cargando).toBe(false);
    expect(result.current.error).toBeInstanceOf(ErrorApp);
    expect(result.current.error?.mensaje).toBe(
      'No tienes permiso para hacer esto. Revisa que tu email esté verificado y tu suscripción activa.',
    );
  });

  it('cancela al desmontar y al cambiar deps', async () => {
    const p = dobleDatos();
    const { rerender, unmount } = await renderHook(({ d }: { d: number }) => useEnVivo(sus(p), [d]), {
      initialProps: { d: 1 },
    });
    expect(p.activas()).toBe(1);
    await rerender({ d: 2 });
    expect(p.activas()).toBe(1);
    await unmount();
    expect(p.activas()).toBe(0);
  });

  it('con null no suscribe y cargando es false', async () => {
    const { result } = await renderHook(() => useEnVivo<string[]>(null, []));
    expect(result.current).toEqual({ datos: undefined, cargando: false, error: null });
  });

  it('al cambiar deps vuelve a cargando y descarta datos del anterior', async () => {
    const p = dobleDatos();
    const { result, rerender } = await renderHook(({ d }: { d: number }) => useEnVivo(sus(p), [d]), {
      initialProps: { d: 1 },
    });
    await act(async () => p.emitir('c', [{ id: 'a', datos: {} }]));
    await rerender({ d: 2 });
    expect(result.current).toMatchObject({ cargando: true, datos: undefined });
  });
});
