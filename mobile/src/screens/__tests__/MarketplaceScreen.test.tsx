import { render } from '@testing-library/react-native';
import { useListings } from '../../hooks/useListings';
import MarketplaceScreen from '../MarketplaceScreen';

jest.mock('../../hooks/useListings', () => ({ useListings: jest.fn() }));
jest.mock('../../api/reference', () => ({
  FALLBACK_COMMODITIES: [{ code: 'MAIZE', name: 'Maize' }],
  referenceApi: {
    listCommodities: jest.fn().mockResolvedValue([]),
    listRegions: jest.fn().mockResolvedValue([]),
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('MarketplaceScreen', () => {
  it('renders current listings and the search and filter controls', () => {
    (useListings as jest.Mock).mockReturnValue({
      listings: [{
        id: 'listing-1', commodity: 'Cassava', pricePerUnit: 50000,
        unit: 'ton', quantity: 12, region: 'Lagos', sellerAddress: 'GABC123',
      }],
      isLoading: false,
      isRefreshing: false,
      isLoadingMore: false,
      error: null,
      refresh: jest.fn(),
      loadMore: jest.fn(),
    });

    const { getByText, getByTestId } = render(
      <MarketplaceScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() } as any} route={{} as any} />,
    );

    expect(getByText('Marketplace')).toBeTruthy();
    expect(getByText('Cassava')).toBeTruthy();
    expect(getByTestId('marketplace-search')).toBeTruthy();
    expect(getByTestId('header-filters')).toBeTruthy();
  });
});
