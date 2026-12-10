import { render, screen } from '@testing-library/react-native';
import { Medidor, TemaProvider } from '../../src/ui';

describe('Medidor', () => {
  it('nombra el nivel y el paso para lectores de pantalla', async () => {
    await render(
      <TemaProvider>
        <Medidor paso={3} nivel="Maduro" />
      </TemaProvider>,
    );
    expect(screen.getByLabelText('Nivel Maduro, 3 de 4')).toBeTruthy();
  });

  it('pinta 4 segmentos, llenos hasta el paso', async () => {
    await render(
      <TemaProvider>
        <Medidor paso={2} />
      </TemaProvider>,
    );
    expect(screen.getByLabelText('Nivel 2 de 4')).toBeTruthy();
    expect(screen.getAllByTestId('medidor-lleno')).toHaveLength(2);
    expect(screen.getAllByTestId('medidor-vacio')).toHaveLength(2);
  });
});
