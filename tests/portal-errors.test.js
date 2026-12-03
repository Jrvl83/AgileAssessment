import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const req = createRequire(new URL('../functions/package.json', import.meta.url));
const { mapPortalError } = req('./lib/portal-errors.js');

describe('mapPortalError', () => {
  it('sin-respuestas -> failed-precondition con mensaje exacto', () => {
    const e = mapPortalError({ code: 'sin-respuestas' }, {});
    expect(e.code).toBe('failed-precondition');
    expect(e.message).toBe('Este equipo no tiene respuestas en ese ciclo');
  });
  it('ciclo/equipo inexistente -> not-found', () => {
    expect(mapPortalError({ code: 'ciclo-no-existe' }, {}).code).toBe('not-found');
    expect(mapPortalError({ code: 'equipo-no-existe' }, {}).code).toBe('not-found');
  });
  it('equipo-sin-org -> failed-precondition', () => {
    const e = mapPortalError({ code: 'equipo-sin-org' }, {});
    expect(e.code).toBe('failed-precondition');
    expect(e.message).toBe('El equipo no tiene organización asignada.');
  });
  it('otro error -> internal', () => {
    expect(mapPortalError(new Error('x'), {}).code).toBe('internal');
  });
});
