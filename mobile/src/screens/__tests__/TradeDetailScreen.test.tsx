import { ActivityIndicator } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { useTradeStore } from '../../stores/tradeStore';
import TradeDetailScreen from '../TradeDetailScreen';

jest.mock('../../stores/tradeStore', () => ({ useTradeStore: jest.fn() }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ token: null, clearAuth: jest.fn() }) }));
jest.mock('../../hooks/useBiometrics', () => ({ useBiometrics: () => ({ authenticate: jest.fn() }) }));
jest.mock('../../api/client', () => ({ __esModule: true, default: { get: jest.fn().mockResolvedValue({ data: [] }) } }));
jest.mock('../../components/AdminErrorBanner', () => ({ AdminErrorBanner: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('TradeDetailScreen', () => {
  it('requests the trade from its navigation route and renders the loading screen', async () => {
    const fetchTrade = jest.fn();
    (useTradeStore as jest.Mock).mockReturnValue({
      currentTrade: null,
      isLoading: true,
      errorView: null,
      lastActionErrorView: null,
      fetchTrade,
      confirmDelivery: jest.fn(),
      initiateDispute: jest.fn(),
      releaseFunds: jest.fn(),
      deposit: jest.fn(),
      clearErrorView: jest.fn(),
    });

    const { UNSAFE_getByType } = render(
      <TradeDetailScreen
        route={{ params: { tradeId: 'TRD123' } } as any}
        navigation={{ goBack: jest.fn(), navigate: jest.fn() } as any}
      />,
    );

    expect(UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    await waitFor(() => expect(fetchTrade).toHaveBeenCalledWith('TRD123'));
  });
});
