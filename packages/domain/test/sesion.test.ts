import { describe, it, expect } from 'vitest';
import { derivarSesion, VERSION_TERMINOS, VERSION_PRIVACIDAD } from '../src';

const AHORA = Date.UTC(2026, 11, 9);
const aceptado = {
  terminos: { version: VERSION_TERMINOS },
  privacidad: { version: VERSION_PRIVACIDAD },
};
const usuario = (extra = {}) => ({ orgId: 'o1', role: 'coach', nombre: 'Ana', email: 'a@x.com', aceptaciones: aceptado, ...extra });
const orgActiva = { suscripcion: { estado: 'activa' } };
const base = { usuarioDoc: usuario(), claims: { orgId: 'o1' }, org: orgActiva, emailVerificado: true };

describe('derivarSesion', () => {
  it('sin documento de usuario: registroIncompleto', () => {
    expect(derivarSesion({ ...base, usuarioDoc: null }, AHORA)).toEqual({ tipo: 'registroIncompleto' });
  });
  it('sin orgId y no super_admin: registroIncompleto', () => {
    expect(derivarSesion({ ...base, usuarioDoc: usuario({ orgId: undefined }) }, AHORA)).toEqual({ tipo: 'registroIncompleto' });
  });
  it('org suspendida: suspendida con mensaje', () => {
    const org = { suscripcion: { estado: 'suspendida' } };
    expect(derivarSesion({ ...base, org }, AHORA)).toEqual({
      tipo: 'suspendida',
      mensaje: 'Cuenta suspendida. Contacta al administrador.',
    });
  });
  it('suspendida se evalúa antes que legales y verificación', () => {
    const d = { ...base, org: null, usuarioDoc: usuario({ aceptaciones: {} }), emailVerificado: false };
    expect(derivarSesion(d, AHORA).tipo).toBe('suspendida');
  });
  it('legales con versión anterior: legalesPendientes aunque el email esté verificado', () => {
    const aceptaciones = { terminos: { version: '2020-01-01' }, privacidad: { version: VERSION_PRIVACIDAD } };
    expect(derivarSesion({ ...base, usuarioDoc: usuario({ aceptaciones }) }, AHORA)).toEqual({ tipo: 'legalesPendientes' });
  });
  it('email sin verificar: sinVerificar', () => {
    expect(derivarSesion({ ...base, emailVerificado: false }, AHORA)).toEqual({ tipo: 'sinVerificar' });
  });
  it('todo en orden: lista con suscripción y escritura', () => {
    expect(derivarSesion(base, AHORA)).toEqual({
      tipo: 'lista',
      nombre: 'Ana',
      esSuperAdmin: false,
      suscripcion: 'activa',
      soloLectura: false,
    });
  });
  it('org vencida: lista en soloLectura', () => {
    const org = { suscripcion: { estado: 'activa', venceEn: AHORA - 1000 } };
    const r = derivarSesion({ ...base, org }, AHORA);
    expect(r).toMatchObject({ tipo: 'lista', suscripcion: 'vencida', soloLectura: true });
  });
  it('super_admin sin orgId: lista, sin suscripción ni soloLectura, exento de legales y verificación', () => {
    const d = {
      usuarioDoc: { role: 'super_admin', email: 's@x.com' },
      claims: { superAdmin: true },
      org: null,
      emailVerificado: false,
    };
    expect(derivarSesion(d, AHORA)).toEqual({
      tipo: 'lista',
      nombre: 's@x.com',
      esSuperAdmin: true,
      suscripcion: null,
      soloLectura: false,
    });
  });
  it('nombre cae al email de Auth antes que al del documento (como la web)', () => {
    const r = derivarSesion({ ...base, email: 'auth@x.com', usuarioDoc: usuario({ nombre: undefined }) }, AHORA);
    expect(r).toMatchObject({ tipo: 'lista', nombre: 'auth@x.com' });
  });
  it('nombre del documento gana sobre el email de Auth', () => {
    const r = derivarSesion({ ...base, email: 'auth@x.com' }, AHORA);
    expect(r).toMatchObject({ tipo: 'lista', nombre: 'Ana' });
  });
  it('nombre cae al email si falta nombre', () => {
    const r = derivarSesion({ ...base, usuarioDoc: usuario({ nombre: undefined }) }, AHORA);
    expect(r).toMatchObject({ tipo: 'lista', nombre: 'a@x.com' });
  });
});
