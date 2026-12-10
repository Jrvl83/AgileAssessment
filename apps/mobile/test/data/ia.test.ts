import { dobleDatos } from './dobles-datos';
import { crearIA } from '../../src/data/ia';
import { ErrorApp } from '../../src/data/errores';

describe('ia', () => {
  it('escucharGuardado lista por orgId y teamId, elige el doc por clave y no llama al callable', () => {
    const p = dobleDatos();
    const escuchar = jest.spyOn(p, 'escuchar');
    const llamar = jest.spyOn(p, 'llamar');
    const cb = jest.fn();
    const baja = crearIA(p).escucharGuardado('o1', 't1', 'Q1 2026', cb, jest.fn());
    expect(escuchar).toHaveBeenCalledWith(
      'analisis_ia',
      [['orgId', '==', 'o1'], ['teamId', '==', 't1']],
      expect.any(Function),
      expect.any(Function),
    );
    p.emitir('analisis_ia', [
      { id: 't1_Q2', datos: { narrativa: 'Otro' } },
      { id: 't1_Q1_2026', datos: { narrativa: 'Hola', generadoEn: '2026-12-01T00:00:00Z' } },
    ]);
    expect(cb).toHaveBeenLastCalledWith({ narrativa: 'Hola', generadoEn: '2026-12-01T00:00:00Z' });
    expect(llamar).not.toHaveBeenCalled();
    baja();
    expect(p.activas()).toBe(0);
  });

  it('escucharGuardado entrega null si no hay doc de ese ciclo', () => {
    const p = dobleDatos();
    const cb = jest.fn();
    crearIA(p).escucharGuardado('o1', 't1', 'Q1', cb, jest.fn());
    p.emitir('analisis_ia', []);
    expect(cb).toHaveBeenLastCalledWith(null);
    p.emitir('analisis_ia', [{ id: 't1_Q2', datos: {} }]);
    expect(cb).toHaveBeenLastCalledWith(null);
  });

  it('IA no activada en el workspace se traduce a consentimiento-ia', async () => {
    const p = dobleDatos();
    jest.spyOn(p, 'llamar').mockRejectedValueOnce({
      code: 'functions/failed-precondition',
      message: 'La IA no está activada para este workspace.',
    });
    await expect(crearIA(p).generar({ teamId: 't1', ciclo: 'Q1', cicloId: 'c1' })).rejects.toMatchObject({
      codigo: 'consentimiento-ia',
    });
  });

  it('generar envía exactamente teamId, ciclo, cicloId y contextoCoach', async () => {
    const p = dobleDatos();
    const llamar = jest
      .spyOn(p, 'llamar')
      .mockResolvedValue({ data: { narrativa: 'x' }, fromCache: true, newResponsesCount: 2, uso: { usados: 1, tope: 10 } });
    const r = await crearIA(p).generar({ teamId: 't1', ciclo: 'Q1', cicloId: 'c1', contextoCoach: 'ctx' });
    expect(llamar).toHaveBeenCalledWith('analyzeTeamWithClaude', { teamId: 't1', ciclo: 'Q1', cicloId: 'c1', contextoCoach: 'ctx' });
    expect(r).toEqual({ data: { narrativa: 'x' }, fromCache: true, uso: { usados: 1, tope: 10 } });
  });

  it('traduce consentimiento y cupo', async () => {
    const p = dobleDatos();
    const ia = crearIA(p);
    const d = { teamId: 't1', ciclo: 'Q1', cicloId: 'c1' };
    jest.spyOn(p, 'llamar').mockRejectedValueOnce({
      code: 'functions/failed-precondition',
      message: 'Falta consentimiento',
      details: { motivo: 'consentimiento-ia' },
    });
    await expect(ia.generar(d)).rejects.toMatchObject({ codigo: 'consentimiento-ia' });
    jest.spyOn(p, 'llamar').mockRejectedValueOnce({ code: 'functions/resource-exhausted', message: 'x' });
    const e = await ia.generar(d).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorApp);
    expect(e).toMatchObject({ codigo: 'cupo-ia', mensaje: 'Usaste todos los análisis de IA de este mes.' });
    jest.spyOn(p, 'llamar').mockRejectedValueOnce({ code: 'functions/failed-precondition', message: 'Se necesitan al menos 3 respuestas' });
    await expect(ia.generar(d)).rejects.toMatchObject({ codigo: 'precondicion', mensaje: 'Se necesitan al menos 3 respuestas' });
  });

  it('aceptarConsentimiento llama activarIA con la versión', async () => {
    const p = dobleDatos();
    const llamar = jest.spyOn(p, 'llamar');
    await crearIA(p).aceptarConsentimiento();
    expect(llamar).toHaveBeenCalledWith('activarIA', { activar: true, versionConsentimiento: '2026-12-03' });
  });
});
