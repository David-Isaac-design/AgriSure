import { render, waitFor } from '@testing-library/react-native';
import { useTradeStore } from '../../stores/tradeStore';
import VaultDashboard from '../VaultDashboard';

jest.mock('../../stores/tradeStore', () => ({ useTradeStore: jest.fn() }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ walletAddress: null, clearAuth: jest.fn() }) }));
jest.mock('../../components/AdminErrorBanner', () => ({ AdminErrorBanner: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('VaultDashboard', () => {
  it('loads trade state and shows the empty vault state when no trades exist', async () => {
    const fetchTrades = jest.fn();
    (useTradeStore as jest.Mock).mockReturnValue({
      trades: [],
      isLoading: false,
      errorView: null,
      lastActionErrorView: null,
      fetchTrades,
      clearErrorView: jest.fn(),
    });

    const { getByText } = render(<VaultDashboard />);

    expect(getByText('Vault Dashboard')).toBeTruthy();
    expect(getByText('Total Locked')).toBeTruthy();
    expect(getByText('No trades yet')).toBeTruthy();
    await waitFor(() => expect(fetchTrades).toHaveBeenCalledTimes(1));
  });
});
