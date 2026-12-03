import React from 'react';
import { render } from '@testing-library/react-native';
import WalletConnectScreen from '../WalletConnectScreen';

describe('WalletConnectScreen', () => {
  it('renders the wallet connection instructions and action', () => {
    const navigation = { replace: jest.fn() };
    const { getByText, getByLabelText } = render(
      <WalletConnectScreen navigation={navigation as never} />,
    );

    expect(getByText('Connect your Stellar Wallet')).toBeTruthy();
    expect(getByLabelText('Connect Wallet')).toBeTruthy();
  });
});
