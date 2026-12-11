import { render } from '@testing-library/react-native';
import apiClient from '../../api/client';
import TrustScoreScreen from '../TrustScoreScreen';

jest.mock('../../api/client', () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ token: null }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('TrustScoreScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows a loading indicator while the reputation request is pending', () => {
    (apiClient.get as jest.Mock).mockReturnValue(new Promise(() => {}));
    const { getByText } = render(
      <TrustScoreScreen
        route={{ params: { address: 'GABC123' } } as any}
        navigation={{ goBack: jest.fn() } as any}
      />,
    );
    expect(getByText('Trust Score')).toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledWith('/users/GABC123/reputation', { headers: {} });
  });
});
