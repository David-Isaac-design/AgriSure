import React from 'react';
import { render } from '@testing-library/react-native';
import CreateTradeScreen from '../CreateTradeScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('CreateTradeScreen', () => {
  it('renders the first trade creation step', () => {
    const navigation = { goBack: jest.fn(), navigate: jest.fn(), replace: jest.fn() };
    const route = { params: undefined };
    const { getByText, getByLabelText } = render(
      <CreateTradeScreen {...({ navigation, route } as never)} />,
    );

    expect(getByText('Step 1: Details')).toBeTruthy();
    expect(getByLabelText('Quantity')).toBeTruthy();
  });
});
