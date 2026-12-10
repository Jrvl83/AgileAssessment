// Organización y usuario de la sesión lista. Las pantallas de (app) siempre tienen sesión lista.
import { useSesion } from './SesionProvider';

export function useContextoOrg(): { orgId: string; uid: string } {
  const { estado, contexto } = useSesion();
  if (estado !== 'lista' || !contexto) throw new Error('useContextoOrg requiere una sesión lista');
  return contexto;
}
