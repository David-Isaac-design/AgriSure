import { render, waitFor } from '@testing-library/react-native';
import apiClient from '../../api/client';
import ProfileScreen from '../ProfileScreen';

jest.mock('../../api/client', () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ token: null }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('ProfileScreen', () => {
  it('uses the address from navigation and renders the counterparty header', async () => {
    (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: null });
    const { getByText } = render(
      <ProfileScreen
        route={{ params: { address: 'GABC123', isSelf: false } } as any}
        navigation={{ goBack: jest.fn(), navigate: jest.fn() } as any}
      />,
    );

    expect(getByText('Counterparty')).toBeTruthy();
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith('/users/GABC123/profile', { headers: {} }));
  });
});
