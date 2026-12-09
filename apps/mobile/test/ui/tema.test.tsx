import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { color } from '@agilelabs/tokens';
import { TemaProvider, useTema } from '../../src/ui';

let mockEsquema: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockEsquema,
}));

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <TemaProvider>{children}</TemaProvider>
);

beforeEach(async () => {
  await AsyncStorage.clear();
  mockEsquema = 'light';
});

describe('useTema', () => {
  it('modo system sigue el esquema del dispositivo', async () => {
    mockEsquema = 'dark';
    const { result } = await renderHook(() => useTema(), { wrapper });
    expect(result.current.modo).toBe('system');
    expect(result.current.esquema).toBe('dark');
    expect(result.current.c).toEqual(color.dark);
  });

  it('setModo("dark") persiste "dark" en al-theme', async () => {
    const { result } = await renderHook(() => useTema(), { wrapper });
    expect(result.current.esquema).toBe('light');
    await act(async () => {
      result.current.setModo('dark');
    });
    expect(result.current.modo).toBe('dark');
    expect(result.current.esquema).toBe('dark');
    await waitFor(async () => {
      expect(await AsyncStorage.getItem('al-theme')).toBe('dark');
    });
  });

  it('restaura la preferencia guardada', async () => {
    await AsyncStorage.setItem('al-theme', 'dark');
    const { result } = await renderHook(() => useTema(), { wrapper });
    await waitFor(() => expect(result.current.modo).toBe('dark'));
  });
});
