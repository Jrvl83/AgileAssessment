import { resumenCierre, type CicloRef, type RespuestaCiclo } from '@agilelabs/domain';
import { useEffect, useMemo, useState } from 'react';
import { useDatos } from '../../data/DatosProvider';
import { aErrorApp } from '../../data/errores';
import { Aviso, Boton, Hoja, Texto } from '../../ui';

interface Props {
  visible: boolean;
  ciclo: CicloRef;
  equipos: { id: string; nombre: string; activo: boolean }[];
  respuestas: (RespuestaCiclo & { equipoId?: string })[];
  /** Se llama al cerrar la hoja, tanto al cancelar como tras cerrar el ciclo. */
  onCerrar: () => void;
}

export function CerrarCiclo({ visible, ciclo, equipos, respuestas, onCerrar }: Props) {
  const { ciclos } = useDatos();
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);
  const r = useMemo(() => resumenCierre(equipos, respuestas, ciclo), [equipos, respuestas, ciclo]);

  useEffect(() => {
    if (visible) {
      setError(undefined);
      setGuardando(false);
    }
  }, [visible]);

  async function cerrar() {
    setError(undefined);
    setGuardando(true);
    try {
      await ciclos.cerrar(ciclo.id);
      onCerrar();
    } catch (e) {
      setError(aErrorApp(e).mensaje);
      setGuardando(false);
    }
  }

  const resp = r.respuestas === 1 ? '1 respuesta' : `${r.respuestas} respuestas`;
  const eq = r.equiposConRespuestas === 1 ? '1 equipo' : `${r.equiposConRespuestas} equipos`;
  return (
    <Hoja visible={visible} titulo={`Cerrar «${ciclo.nombre}»`} onCerrar={onCerrar}>
      <Texto>{`${resp} de ${eq}`}</Texto>
      {r.equiposSinRespuestas.length ? (
        <Texto variante="secondary" tono="secundario">{`Sin respuestas: ${r.equiposSinRespuestas.join(', ')}`}</Texto>
      ) : null}
      <Texto variante="secondary" tono="secundario">
        Podrás abrir un ciclo nuevo cuando quieras. Las respuestas ya recibidas se conservan.
      </Texto>
      {error ? (
        <Aviso tipo="error">
          <Texto>{error}</Texto>
        </Aviso>
      ) : null}
      <Boton titulo="Cerrar ciclo" onPress={() => void cerrar()} cargando={guardando} />
      <Boton titulo="Cancelar" variante="secundario" onPress={onCerrar} />
    </Hoja>
  );
}
