import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { responsePatch, analysisPatch, webhookPatch, planPatch, orgPatch, orgParaUsuario, workspaceCleanPatch } = require('../functions/lib/migration.js');
const { SECTIONS, DIMS } = require('../assessment-config.js');

const cfg = { sections: SECTIONS, dims: DIMS, overrides: {} };

function allAnswers(v) {
  const a = {};
  SECTIONS.forEach((s) => s.questions.forEach((_, qi) => (a[`${s.id}_${qi}`] = v)));
  return a;
}

describe('responsePatch', () => {
  it('añade ownerId desde el equipo cuando falta', () => {
    const p = responsePatch({ equipoId: 't1', scoreEventos: 5 }, 'coachA', cfg);
    expect(p.set.ownerId).toBe('coachA');
    expect(p.remove).toEqual([]);
  });

  it('no inventa ownerId si el equipo no existe', () => {
    expect(responsePatch({ equipoId: 'nope', scoreEventos: 5 }, undefined, cfg)).toBeNull();
  });

  it('convierte puntajes mal nombrados recalculando desde answers y normalizando a DIMS.max', () => {
    const resp = { equipoId: 't1', ownerId: 'coachA', answers: allAnswers(3), eventos: 14, backlog: 9 };
    const p = responsePatch(resp, 'coachA', cfg);
    DIMS.forEach((d) => expect(p.set[d.storeKey]).toBe(d.max));
    expect(p.remove).toEqual(expect.arrayContaining(['eventos', 'backlog']));
    expect(p.set).not.toHaveProperty('ownerId');
  });

  it('no pisa un storeKey existente pero sí elimina el campo mal nombrado', () => {
    const resp = { equipoId: 't1', ownerId: 'coachA', answers: allAnswers(3), scoreEventos: 7, eventos: 14 };
    const p = responsePatch(resp, 'coachA', cfg);
    expect(p.set).not.toHaveProperty('scoreEventos');
    expect(p.remove).toContain('eventos');
  });

  it('es idempotente: un documento ya migrado no genera cambios', () => {
    const resp = { equipoId: 't1', ownerId: 'coachA', answers: allAnswers(2), scoreEventos: 8 };
    expect(responsePatch(resp, 'coachA', cfg)).toBeNull();
  });
});

describe('analysisPatch', () => {
  const owners = new Map([['teamA', 'coachA']]);
  it('añade ownerId y teamId derivados del id del documento', () => {
    expect(analysisPatch('teamA_Q1_2026', { narrativa: 'x' }, owners)).toEqual({
      set: { ownerId: 'coachA', teamId: 'teamA' },
    });
  });
  it('es idempotente', () => {
    expect(analysisPatch('teamA_Q1', { ownerId: 'coachA', teamId: 'teamA' }, owners)).toBeNull();
  });
  it('devuelve null si el equipo no existe', () => {
    expect(analysisPatch('ghost_Q1', {}, owners)).toBeNull();
  });
});

describe('webhookPatch', () => {
  it('mueve una URL existente al documento privado', () => {
    expect(webhookPatch({ webhookUrl: 'https://h.example.com' })).toEqual({
      privateSet: { webhookUrl: 'https://h.example.com' },
      removeFromPublic: true,
    });
  });
  it('una URL vacía solo se elimina del documento público', () => {
    expect(webhookPatch({ webhookUrl: '' })).toEqual({ privateSet: null, removeFromPublic: true });
  });
  it('es idempotente', () => {
    expect(webhookPatch({ briefingTexto: 'x' })).toBeNull();
  });
});

describe('planPatch', () => {
  it('añade ownerId desde el equipo cuando falta', () => {
    expect(planPatch({ equipoId: 't1' }, 'coachA')).toEqual({ set: { ownerId: 'coachA' } });
  });
  it('corrige ownerId vacío', () => {
    expect(planPatch({ equipoId: 't1', ownerId: '' }, 'coachA')).toEqual({ set: { ownerId: 'coachA' } });
  });
  it('es idempotente', () => {
    expect(planPatch({ equipoId: 't1', ownerId: 'coachA' }, 'coachA')).toBeNull();
  });
  it('no inventa ownerId si el equipo no existe', () => {
    expect(planPatch({ equipoId: 'nope' }, undefined)).toBeNull();
  });
});

describe('orgPatch', () => {
  it('añade orgId desde ownerId', () => expect(orgPatch({ ownerId: 'u1' }, { u1: 'u1' })).toEqual({ set: { orgId: 'u1' } }));
  it('no toca si ya tiene orgId', () => expect(orgPatch({ ownerId: 'u1', orgId: 'u1' }, { u1: 'u1' })).toBeNull());
  it('sin owner resoluble devuelve null', () => {
    expect(orgPatch({}, {})).toBeNull();
    expect(orgPatch({ ownerId: 'x' }, { u1: 'u1' })).toBeNull();
  });
});

describe('orgParaUsuario', () => {
  it('usuario inactivo da org suspendida', () => expect(orgParaUsuario('u2', { activo: false }).estado).toBe('suspendida'));
  it('usuario activo da org activa con orgId = uid', () => {
    expect(orgParaUsuario('u1', { activo: true })).toEqual({ orgId: 'u1', estado: 'activa' });
    expect(orgParaUsuario('u1', {})).toEqual({ orgId: 'u1', estado: 'activa' });
  });
});

describe('workspaceCleanPatch', () => {
  it('quita campos fuera de la lista', () => {
    expect(workspaceCleanPatch({ aiEnabled: true, webhookUrl: 'https://x', otro: 1 })).toEqual({ remove: ['webhookUrl', 'otro'] });
  });
  it('es idempotente', () => expect(workspaceCleanPatch({ aiEnabled: true, marca: 'm' })).toBeNull());
});
