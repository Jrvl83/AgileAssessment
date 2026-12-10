// Estado de sesión de la app: escucha a Auth, lee la sesión y la deriva con el dominio
// (mismo orden de decisión que cargarSesion de la web). La navegación según este estado vive
// en NavegacionProtegida (usada solo por app/_layout.tsx); las pantallas no redirigen.
import { derivarSesion, type EstadoSesion } from '@agilelabs/domain';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Cuenta, UsuarioAuth } from '../../data';
import { ErrorApp, MENSAJES } from '../../data/errores';

export type EstadoApp = 'cargando' | 'anonimo' | 'error' | EstadoSesion['tipo'];
export type SesionLista = Extract<EstadoSesion, { tipo: 'lista' }>;

export interface ValorSesion {
  estado: EstadoApp;
  datos?: SesionLista;
  /** Organización y uid del usuario cuando la sesión está lista. */
  contexto?: { orgId: string; uid: string };
  error?: ErrorApp;
  /** Mensaje para mostrar en login (suspendida, fallo al iniciar sesión) o en Completar registro. */
  aviso?: string;
  /** Email del usuario de Auth actual. */
  email?: string;
  /** displayName o parte local del email (como nombreSugerido de la web). */
  nombreSugerido: string;
  cuenta: Cuenta;
  /** Tras un error de carga: vuelve a leer la sesión mostrando 'cargando'. */
  reintentar(): void;
  /** Vuelve a leer la sesión sin pasar por 'cargando' y devuelve el estado resultante. */
  refrescar(): Promise<EstadoApp>;
  /** Registro con protección contra la carrera observador/completarRegistro. */
  registrar(d: { nombre: string; email: string; password: string }): Promise<void>;
  /** Cierra sesión; el aviso opcional se muestra luego en login. */
  cerrarSesion(aviso?: string): Promise<void>;
  limpiarAviso(): void;
}

interface Estado {
  estado: EstadoApp;
  datos?: SesionLista;
  contexto?: { orgId: string; uid: string };
  error?: ErrorApp;
}

const SesionContexto = createContext<ValorSesion | null>(null);

function sugerirNombre(u: UsuarioAuth | null): string {
  if (!u) return '';
  return u.displayName || (u.email ? (u.email.split('@')[0] ?? '') : '');
}

function mensajeDe(e: unknown): string {
  if (e instanceof ErrorApp) return e.mensaje;
  return e instanceof Error && e.message ? e.message : MENSAJES.desconocido;
}

export function SesionProvider({ cuenta, children }: { cuenta: Cuenta; children: ReactNode }) {
  const [s, setS] = useState<Estado>({ estado: 'cargando' });
  const [aviso, setAviso] = useState<string | undefined>();
  const [usuario, setUsuario] = useState<UsuarioAuth | null>(null);
  const usuarioRef = useRef<UsuarioAuth | null>(null);
  const estadoRef = useRef<EstadoApp>('cargando');
  // Generación de lectura: solo aplica el resultado de la última (descarta lecturas viejas).
  const generacion = useRef(0);
  // Mientras se registra, el observador no dispara lecturas (verían el registro a medias).
  const registrando = useRef(false);

  const fijar = useCallback((e: Estado) => {
    estadoRef.current = e.estado;
    setS(e);
  }, []);

  // Cierra la sesión dejando un mensaje para el login (como state.loginMessage + signOut de la web).
  const salirConAviso = useCallback(
    (mensaje: string) => {
      generacion.current++;
      setAviso(mensaje);
      fijar({ estado: 'anonimo' });
      cuenta.cerrarSesion().catch(() => {});
    },
    [cuenta, fijar],
  );

  const cargar = useCallback(
    async (u: UsuarioAuth): Promise<EstadoApp> => {
      const id = ++generacion.current;
      try {
        const d = await cuenta.leerSesion(u);
        if (id !== generacion.current) return estadoRef.current;
        const e = derivarSesion(d, Date.now());
        if (e.tipo === 'suspendida') {
          salirConAviso(e.mensaje);
          return 'anonimo';
        }
        const orgDoc = d.usuarioDoc?.orgId;
        const orgId = d.claims.orgId ?? (typeof orgDoc === 'string' ? orgDoc : undefined);
        fijar(
          e.tipo === 'lista'
            ? { estado: 'lista', datos: e, contexto: orgId ? { orgId, uid: u.uid } : undefined }
            : { estado: e.tipo },
        );
        return e.tipo;
      } catch (err) {
        if (id !== generacion.current) return estadoRef.current;
        // Sin red: pantalla de error con reintento (no se pierde la sesión guardada).
        // Cualquier otro fallo (p. ej. sincronizarSesion rechazado, App Check): como la web,
        // se cierra la sesión y el mensaje se muestra en login.
        if (err instanceof ErrorApp && err.codigo !== 'sin-red') {
          salirConAviso(err.mensaje);
          return 'anonimo';
        }
        const error = err instanceof ErrorApp ? err : new ErrorApp('desconocido', mensajeDe(err));
        fijar({ estado: 'error', error });
        return 'error';
      }
    },
    [cuenta, fijar, salirConAviso],
  );

  useEffect(
    () =>
      cuenta.observarUsuario((u) => {
        usuarioRef.current = u;
        setUsuario(u);
        if (registrando.current) return;
        if (!u) {
          generacion.current++;
          fijar({ estado: 'anonimo' });
          return;
        }
        fijar({ estado: 'cargando' });
        void cargar(u);
      }),
    [cuenta, cargar, fijar],
  );

  const reintentar = useCallback(() => {
    const u = usuarioRef.current;
    if (!u) {
      fijar({ estado: 'anonimo' });
      return;
    }
    fijar({ estado: 'cargando' });
    void cargar(u);
  }, [cargar, fijar]);

  const refrescar = useCallback(async (): Promise<EstadoApp> => {
    const u = usuarioRef.current;
    if (!u) return estadoRef.current;
    return cargar(u);
  }, [cargar]);

  const registrar = useCallback(
    async (d: { nombre: string; email: string; password: string }) => {
      registrando.current = true;
      let fallo: unknown = null;
      try {
        await cuenta.registrar(d);
      } catch (e) {
        fallo = e;
      } finally {
        registrando.current = false;
      }
      // Si el usuario de Auth llegó a crearse, la sesión se lee ahora (con el registro ya completo,
      // o a medias si completarRegistro falló: entonces "Completar registro" muestra el error).
      if (usuarioRef.current) {
        if (fallo) setAviso(mensajeDe(fallo));
        await cargar(usuarioRef.current);
      }
      if (fallo) throw fallo;
    },
    [cuenta, cargar],
  );

  const cerrarSesion = useCallback(
    async (mensaje?: string) => {
      setAviso(mensaje);
      await cuenta.cerrarSesion();
    },
    [cuenta],
  );

  const limpiarAviso = useCallback(() => setAviso(undefined), []);

  const valor = useMemo<ValorSesion>(
    () => ({
      estado: s.estado,
      datos: s.datos,
      contexto: s.contexto,
      error: s.error,
      aviso,
      email: usuario?.email ?? undefined,
      nombreSugerido: sugerirNombre(usuario),
      cuenta,
      reintentar,
      refrescar,
      registrar,
      cerrarSesion,
      limpiarAviso,
    }),
    [s, aviso, usuario, cuenta, reintentar, refrescar, registrar, cerrarSesion, limpiarAviso],
  );

  return <SesionContexto.Provider value={valor}>{children}</SesionContexto.Provider>;
}

export function useSesion(): ValorSesion {
  const v = useContext(SesionContexto);
  if (!v) throw new Error('useSesion requiere <SesionProvider>');
  return v;
}
