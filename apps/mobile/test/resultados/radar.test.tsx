import { render, screen } from '@testing-library/react-native';
import { Radar } from '../../src/features/resultados/Radar';
import { TemaProvider } from '../../src/ui';

const ETIQUETAS = ['Ceremonias', 'Product Backlog', 'Dev Team', 'Transparencia', 'Exc. Técnica', 'Orient. Cliente'];

async function montar(valores: number[]) {
  await render(
    <TemaProvider>
      <Radar valores={valores} etiquetas={ETIQUETAS} />
    </TemaProvider>,
  );
}

describe('Radar', () => {
  it('describe los seis valores en su etiqueta accesible', async () => {
    await montar([75, 56, 67, 83, 44, 67]);
    expect(
      screen.getByLabelText(
        'Radar de seis dimensiones: Ceremonias 75 %, Product Backlog 56 %, Dev Team 67 %, Transparencia 83 %, Exc. Técnica 44 %, Orient. Cliente 67 %',
      ),
    ).toBeTruthy();
  });

  it('con todo en 0 no lanza', async () => {
    await montar([0, 0, 0, 0, 0, 0]);
    expect(screen.getByLabelText(/^Radar de seis dimensiones: Ceremonias 0 %/)).toBeTruthy();
  });

  it('con todo en 100 no lanza', async () => {
    await montar([100, 100, 100, 100, 100, 100]);
    expect(screen.getByLabelText(/Orient\. Cliente 100 %$/)).toBeTruthy();
  });
});
