import { render, waitFor } from '@testing-library/react-native';
import apiClient from '../../api/client';
import DisputeDetailScreen from '../DisputeDetailScreen';

jest.mock('../../api/client', () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ token: 'test-token' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('DisputeDetailScreen', () => {
  it('requests the dispute named in the route and renders the detail header', async () => {
    (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: null, headers: {} });
    const { getByText } = render(
      <DisputeDetailScreen
        route={{ params: { id: 'DSP-12' } } as any}
        navigation={{ goBack: jest.fn(), navigate: jest.fn() } as any}
      />,
    );

    expect(getByText('Dispute')).toBeTruthy();
    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith('/disputes/DSP-12', {
        headers: { Authorization: 'Bearer test-token' },
      });
    });
  });
});
