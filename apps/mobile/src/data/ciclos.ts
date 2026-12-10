// Datos de ciclos: mismas escrituras y orden que la web (addCycle / toggleCycle).
import { ordenarCiclos, type CicloDoc } from '@agilelabs/domain';
import { HORA_SERVIDOR, type DocLeido, type PuertoDatos } from './datos';
import { ErrorApp, traducirDatos } from './errores';

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();

function aCiclo(d: DocLeido): CicloDoc {
  const x = d.datos;
  return {
    id: d.id,
    nombre: String(x.nombre ?? ''),
    activo: x.activo === true,
    creadoEn: x.creadoEn as CicloDoc['creadoEn'],
    ownerId: typeof x.ownerId === 'string' ? x.ownerId : undefined,
  };
}

/** "Ciclo N" con N = cantidad + 1, saltando los nombres ya usados. */
export function sugerirNombreCiclo(ciclos: CicloDoc[]): string {
  const usados = new Set(ciclos.map((c) => norm(c.nombre)));
  let n = ciclos.length + 1;
  while (usados.has(norm(`Ciclo ${n}`))) n++;
  return `Ciclo ${n}`;
}

export function crearCiclos(p: PuertoDatos) {
  return {
    escuchar(orgId: string, cb: (c: CicloDoc[]) => void, err: (e: unknown) => void): () => void {
      return p.escuchar('ciclos', [['orgId', '==', orgId]], (docs) => cb(ordenarCiclos(docs.map(aCiclo))), err);
    },
    crearYAbrir: (ctx: { orgId: string; uid: string }, nombre: string, ciclos: CicloDoc[]): Promise<string> =>
      traducirDatos(async () => {
        const n = nombre.trim();
        if (!n) throw new ErrorApp('validacion', 'Escribe un nombre para el ciclo.');
        if (ciclos.some((c) => norm(c.nombre) === norm(n))) {
          throw new ErrorApp('validacion', `Ya existe un ciclo llamado "${n}".`);
        }
        const id = await p.crear('ciclos', {
          nombre: n,
          activo: false,
          ownerId: ctx.uid,
          orgId: ctx.orgId,
          creadoEn: HORA_SERVIDOR,
        });
        const abiertos = ciclos.filter((c) => c.activo && c.id !== id);
        if (abiertos.length) {
          await p.lote(
            abiertos.map((c) => ({ tipo: 'actualizar' as const, col: 'ciclos', id: c.id, datos: { activo: false } })),
          );
        }
        await p.actualizar('ciclos', id, { activo: true });
        return id;
      }),
    cerrar: (id: string): Promise<void> => traducirDatos(() => p.actualizar('ciclos', id, { activo: false })),
  };
}
