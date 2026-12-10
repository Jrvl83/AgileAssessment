// Organización y usuario de la sesión lista. Las pantallas de (app) siempre tienen sesión lista.
import { useSesion } from './SesionProvider';

export function useContextoOrg(): { orgId: string; uid: string } {
  const { estado, contexto } = useSesion();
  if (estado !== 'lista' || !contexto) throw new Error('useContextoOrg requiere una sesión lista');
  return contexto;
}

/**
 * Como useContextoOrg, pero null mientras la sesión no está lista: al cerrar sesión la pantalla de
 * (app) sigue montada un instante antes de la redirección y no debe romperse.
 */
export function useContextoOrgSiLista(): { orgId: string; uid: string } | null {
  const { estado, contexto } = useSesion();
  return estado === 'lista' && contexto ? contexto : null;
}
