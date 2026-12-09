import { render, screen } from '@testing-library/react-native';
import { Aviso, TemaProvider, Texto } from '../../src/ui';

describe('Aviso', () => {
  it('el aviso de error tiene rol alert', async () => {
    await render(
      <TemaProvider>
        <Aviso tipo="error">
          <Texto>Algo falló</Texto>
        </Aviso>
      </TemaProvider>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('el aviso informativo no tiene rol alert', async () => {
    await render(
      <TemaProvider>
        <Aviso tipo="info">
          <Texto>Dato</Texto>
        </Aviso>
      </TemaProvider>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
