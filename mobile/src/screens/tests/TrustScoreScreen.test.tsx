import { render } from '@testing-library/react-native';
import apiClient from '../../api/client';
import TrustScoreScreen from '../TrustScoreScreen';

jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ token: 'test-token' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('TrustScoreScreen', () => {
  it('loads the requested address and renders the current trust score', async () => {
    (apiClient.get as jest.Mock).mockResolvedValueOnce({
      data: {
        address: 'GABC123',
        overallScore: 85,
        components: [{ label: 'Trade History', score: 9, maxScore: 10, detail: 'Recent trades' }],
        computedAt: '2026-01-15T10:00:00Z',
      },
    });

    const { findByText } = render(
      <TrustScoreScreen
        route={{ params: { address: 'GABC123' } } as any}
        navigation={{ goBack: jest.fn() } as any}
      />,
    );

    expect(await findByText('85')).toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledWith('/users/GABC123/reputation', {
      headers: { Authorization: 'Bearer test-token' },
    });
  });
});
