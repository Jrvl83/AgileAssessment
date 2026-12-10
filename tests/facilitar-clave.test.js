import { describe, it, expect } from 'vitest';
import { claveAnalisisFacilitar } from '../src/lib/facilitar.js';

describe('claveAnalisisFacilitar', () => {
  it('normaliza el nombre del ciclo como las Cloud Functions', () => {
    expect(claveAnalisisFacilitar('t1', 'Q1 2026')).toBe('t1_Q1_2026');
  });
  it('sin ciclo usa Todos', () => {
    expect(claveAnalisisFacilitar('t1', '')).toBe('t1_Todos');
  });
});
