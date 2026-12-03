import { render, waitFor } from '@testing-library/react-native';
import { AppNavigator } from './AppNavigator';
import * as useDeepLinkHook from '../hooks/useDeepLink';

const mockRegisteredRoutes: string[] = [];
jest.mock('@react-navigation/native', () => ({
  NavigationContainer: ({ children }: any) => children,
}));
jest.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => ({
    Navigator: ({ children }: any) => children,
    Screen: ({ name }: any) => {
      mockRegisteredRoutes.push(name);
      return null;
    },
  }),
}));
jest.mock('../screens/WalletConnectScreen', () => 'WalletConnectScreen');
jest.mock('../screens/TradeListScreen', () => 'TradeListScreen');
jest.mock('../screens/OnboardingScreen', () => 'OnboardingScreen');
jest.mock('../screens/TradeDetailScreen', () => 'TradeDetailScreen');
jest.mock('../screens/DisputeDetailScreen', () => 'DisputeDetailScreen');
jest.mock('../screens/CreateTradeScreen', () => 'CreateTradeScreen');
jest.mock('../screens/MarketplaceScreen', () => 'MarketplaceScreen');
jest.mock('../screens/ListingDetailScreen', () => 'ListingDetailScreen');
jest.mock('../screens/CreateListingScreen', () => 'CreateListingScreen');
jest.mock('../screens/DriverHomeScreen', () => 'DriverHomeScreen');
jest.mock('../screens/DriverAttestationScreen', () => 'DriverAttestationScreen');
jest.mock('../screens/EvidenceCaptureScreen', () => 'EvidenceCaptureScreen');
jest.mock('../screens/VaultDashboard', () => 'VaultDashboard');
jest.mock('../screens/AdminStreamsOverviewScreen', () => 'AdminStreamsOverviewScreen');
jest.mock('../screens/AdminTradesBatchScreen', () => 'AdminTradesBatchScreen');
jest.mock('../screens/AdminContractScreen', () => 'AdminContractScreen');
jest.mock('../screens/AdminFeaturesScreen', () => 'AdminFeaturesScreen');
jest.mock('../screens/AdminActionSuccessScreen', () => 'AdminActionSuccessScreen');
jest.mock('../screens/CoopHomeScreen', () => 'CoopHomeScreen');
jest.mock('../screens/MediatorDisputeListScreen', () => 'MediatorDisputeListScreen');
jest.mock('../screens/MediatorDisputeReviewScreen', () => 'MediatorDisputeReviewScreen');
jest.mock('../screens/ProfileScreen', () => 'ProfileScreen');
jest.mock('../screens/TrustScoreScreen', () => 'TrustScoreScreen');
jest.mock('../screens/LeaveReviewScreen', () => 'LeaveReviewScreen');
jest.mock('../screens/SecuritySettingsScreen', () => 'SecuritySettingsScreen');
jest.mock('../hooks/useDeepLink', () => ({ useDeepLink: jest.fn() }));

describe('AppNavigator', () => {
  const handleUrl = jest.fn();
  const resumePendingDeepLink = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockRegisteredRoutes.length = 0;
    (useDeepLinkHook.useDeepLink as jest.Mock).mockReturnValue({ handleUrl, resumePendingDeepLink });
  });

  it.each([true, false])('renders the navigation stack for authenticated=%s', (isAuthenticated) => {
    render(<AppNavigator isAuthenticated={isAuthenticated} />);

    expect(mockRegisteredRoutes).toEqual(expect.arrayContaining([
      'WalletConnect', 'TradeDetail', 'Marketplace', 'DriverHome', 'TrustScore',
    ]));
  });

  it('resumes a parked deep link after authentication', async () => {
    render(<AppNavigator isAuthenticated />);
    await waitFor(() => expect(resumePendingDeepLink).toHaveBeenCalled());
  });

  it('registers initial and warm-start URL handlers', async () => {
    render(<AppNavigator isAuthenticated={false} />);
    await waitFor(() => expect(handleUrl).toHaveBeenCalledTimes(1));
  });
});
