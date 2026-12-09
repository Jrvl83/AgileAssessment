// Pantalla temporal: muestra tema y componentes base. Se reemplaza en las tareas siguientes.
import { BRAND_NAME, MADE_WITH } from '@agilelabs/tokens';
import { useState } from 'react';
import { Aviso, Boton, Campo, Pantalla, Tarjeta, Texto, useTema } from '../src/ui';

export default function Inicio() {
  const { modo, setModo } = useTema();
  const [correo, setCorreo] = useState('');
  return (
    <Pantalla titulo={BRAND_NAME}>
      <Texto variante="secondary" tono="secundario">
        {MADE_WITH}
      </Texto>
      <Tarjeta>
        <Texto variante="subtitle">Esqueleto de la app</Texto>
        <Campo etiqueta="Correo" valor={correo} onCambio={setCorreo} tipo="email" autoComplete="email" />
        <Boton titulo="Continuar" onPress={() => {}} />
        <Boton titulo="Cancelar" variante="secundario" onPress={() => {}} />
      </Tarjeta>
      <Aviso tipo="info">
        <Texto variante="secondary">Modo de tema: {modo}</Texto>
      </Aviso>
      <Boton
        titulo="Cambiar tema"
        variante="secundario"
        onPress={() => setModo(modo === 'light' ? 'dark' : modo === 'dark' ? 'system' : 'light')}
      />
    </Pantalla>
  );
}
