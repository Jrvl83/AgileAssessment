import { crearEnlaces } from '../../src/data/enlaces';
import { dobleDatos } from './dobles-datos';

describe('enlaceEquipo', () => {
  it('usa el token de portales sin llamar al callable', async () => {
    const p = dobleDatos({ portales: [{ id: 'tok123', datos: { teamId: 'e1', orgId: 'o1' } }] });
    const url = await crearEnlaces(p, 'https://x.web.app').enlaceEquipo('o1', 'e1');
    expect(url).toBe('https://x.web.app/e/tok123');
    expect(p.escrituras.filter((w) => w.op === 'llamar')).toHaveLength(0);
    expect(p.activas()).toBe(0);
  });

  it('sin portal llama resolverEnlaceEquipo una vez y usa su token', async () => {
    const p = dobleDatos({ portales: [] });
    p.llamar = jest.fn(async () => ({ token: 'nuevo' }));
    const url = await crearEnlaces(p, 'https://x.web.app').enlaceEquipo('o1', 'e1');
    expect(url).toBe('https://x.web.app/e/nuevo');
    expect(p.llamar).toHaveBeenCalledTimes(1);
    expect(p.llamar).toHaveBeenCalledWith('resolverEnlaceEquipo', { workspaceId: 'o1', equipoId: 'e1' });
  });

  it('traduce el error de lectura', async () => {
    const p = dobleDatos();
    const prom = crearEnlaces(p, 'https://x').enlaceEquipo('o1', 'e1');
    p.fallar(Object.assign(new Error('x'), { code: 'permission-denied' }));
    await expect(prom).rejects.toMatchObject({ codigo: 'permiso' });
  });
});
