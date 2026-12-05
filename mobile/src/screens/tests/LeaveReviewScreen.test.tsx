import { render, waitFor } from '@testing-library/react-native';
import apiClient from '../../api/client';
import LeaveReviewScreen from '../LeaveReviewScreen';

jest.mock('../../api/client', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: () => ({ token: null }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('LeaveReviewScreen', () => {
  it('checks whether this trade already has a review before showing the form', async () => {
    (apiClient.get as jest.Mock).mockRejectedValueOnce(new Error('No review yet'));
    const { findByText } = render(
      <LeaveReviewScreen
        route={{ params: { tradeId: 'TRD-9', counterpartyAddress: 'GCOUNTERPARTY' } } as any}
        navigation={{ goBack: jest.fn(), navigate: jest.fn() } as any}
      />,
    );

    expect(await findByText('Rate your counterparty')).toBeTruthy();
    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith('/trades/TRD-9/review/mine', { headers: {} });
    });
  });
});
