// Dobles y montaje compartidos por las pruebas del flujo de cuenta.
// Se usa la capa de cuenta real (crearCuenta) sobre un puerto de Firebase doble, y el mismo
// árbol de proveedores y navegación protegida que app/_layout.tsx.
import { VERSION_PRIVACIDAD, VERSION_TERMINOS } from '@agilelabs/domain';
import { act, renderRouter } from 'expo-router/testing-library';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { crearCuenta, type PuertoFirebase, type UsuarioAuth } from '../../src/data/cuenta';
import { NavegacionProtegida } from '../../src/features/cuenta/NavegacionProtegida';
import { SesionProvider } from '../../src/features/cuenta/SesionProvider';
import AceptarLegales from '../../src/features/cuenta/pantallas/AceptarLegales';
import CompletarRegistro from '../../src/features/cuenta/pantallas/CompletarRegistro';
import Login from '../../src/features/cuenta/pantallas/Login';
import Recuperar from '../../src/features/cuenta/pantallas/Recuperar';
import Registro from '../../src/features/cuenta/pantallas/Registro';
import Verificacion from '../../src/features/cuenta/pantallas/Verificacion';
import Ajustes from '../../src/features/cuenta/pantallas/Ajustes';
import { crearDatos, DatosProvider } from '../../src/data/DatosProvider';
import TusEquipos from '../../src/features/equipos/TusEquipos';
import { Texto, TemaProvider, useTema } from '../../src/ui';
import { dobleDatos } from '../data/dobles-datos';

export const fb = (code: string, message = 'x') => Object.assign(new Error(message), { code });

export const LEGALES_VIGENTES = {
  terminos: { version: VERSION_TERMINOS },
  privacidad: { version: VERSION_PRIVACIDAD },
};

export const DOC_USUARIO = { orgId: 'o1', role: 'coach', nombre: 'Ana', aceptaciones: LEGALES_VIGENTES };
export const DOC_ORG = { suscripcion: { estado: 'prueba' } };

export type UsuarioDoble = UsuarioAuth & { emailVerified: boolean };

export function usuarioDoble(extra: Partial<UsuarioAuth> = {}): UsuarioDoble {
  return {
    uid: 'u1',
    email: 'ana@example.com',
    displayName: null,
    emailVerified: true,
    getIdTokenResult: jest.fn(async () => ({ claims: { orgId: 'o1', email_verified: true } })),
    getIdToken: jest.fn(async () => 'token'),
    reload: jest.fn(async () => {}),
    ...extra,
  };
}

export interface PuertoPrueba extends jest.Mocked<PuertoFirebase> {
  /** Emite un cambio de usuario como lo haría onAuthStateChanged. */
  emitir(u: UsuarioAuth | null): void;
  docs: Record<string, Record<string, unknown> | null>;
}

// Puerto doble: `docs` guarda los documentos por 'coleccion/id'. Sin usuario al empezar.
export function puertoDoble(): PuertoPrueba {
  let oyente: ((u: UsuarioAuth | null) => void) | null = null;
  let actual: UsuarioAuth | null = null;
  const docs: PuertoPrueba['docs'] = {};
  const p = {
    docs,
    emitir(u: UsuarioAuth | null) {
      actual = u;
      oyente?.(u);
    },
    iniciarSesion: jest.fn<Promise<void>, [string, string]>(async () => {}),
    crearUsuario: jest.fn<Promise<void>, [string, string]>(async () => {}),
    enviarVerificacion: jest.fn(async () => {}),
    enviarRecuperacion: jest.fn<Promise<void>, [string]>(async () => {}),
    reautenticar: jest.fn<Promise<void>, [string]>(async () => {}),
    cerrarSesion: jest.fn(async () => {
      p.emitir(null);
    }),
    usuarioActual: jest.fn(() => actual),
    observarUsuario: jest.fn<() => void, [(u: UsuarioAuth | null) => void]>((cb) => {
      oyente = cb;
      return () => {
        oyente = null;
      };
    }),
    llamar: jest.fn<Promise<unknown>, [string, unknown?]>(async () => ({})),
    leerDoc: jest.fn<Promise<Record<string, unknown> | null>, [string, string]>(
      async (coleccion, id) => docs[`${coleccion}/${id}`] ?? null,
    ),
  };
  return p as PuertoPrueba;
}

/** Usuario con registro completo, legales vigentes y org en prueba. */
export function conSesionLista(p: PuertoPrueba): void {
  p.docs['usuarios/u1'] = { ...DOC_USUARIO };
  p.docs['organizaciones/o1'] = { ...DOC_ORG };
}

/** Deja correr las promesas pendientes ya resueltas (sin temporizadores: pueden ser falsos). */
export async function vaciarPromesas(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
}

// Muestra el modo de tema vigente para poder comprobarlo desde las pruebas.
function ModoActual() {
  const { modo } = useTema();
  return <Texto>{`modo:${modo}`}</Texto>;
}

// Inicio real (Tus equipos) sobre una capa de datos doble sin equipos ni ciclos.
const datosVacios = () => crearDatos(dobleDatos({ equipos: [], ciclos: [], respuestas: [] }));

function Inicio() {
  const [datos] = useState(datosVacios);
  return (
    <DatosProvider datos={datos}>
      <TusEquipos />
      <ModoActual />
    </DatosProvider>
  );
}

export async function montarApp(p: PuertoPrueba, initialUrl = '/') {
  const cuenta = crearCuenta(p);
  function Raiz() {
    return (
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
      >
        <TemaProvider>
          <SesionProvider cuenta={cuenta}>
            <NavegacionProtegida />
          </SesionProvider>
        </TemaProvider>
      </SafeAreaProvider>
    );
  }
  return renderRouter(
    {
      _layout: Raiz,
      '(auth)/login': Login,
      '(auth)/registro': Registro,
      '(auth)/recuperar': Recuperar,
      '(cuenta)/verificacion': Verificacion,
      '(cuenta)/completar-registro': CompletarRegistro,
      '(cuenta)/legales': AceptarLegales,
      '(app)/index': Inicio,
      '(app)/ajustes': () => (
        <>
          <Ajustes />
          <ModoActual />
        </>
      ),
    },
    { initialUrl },
  );
}
