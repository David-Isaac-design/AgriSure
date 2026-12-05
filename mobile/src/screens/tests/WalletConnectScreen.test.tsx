import { render, screen } from '@testing-library/react-native';
import WalletConnectScreen from '../WalletConnectScreen';

describe('WalletConnectScreen', () => {
  it('shows a wallet connection action', () => {
    const navigation = { replace: jest.fn() };
    render(<WalletConnectScreen navigation={navigation as never} />);

    expect(screen.getByText('Connect your Stellar Wallet')).toBeTruthy();
    expect(screen.getByLabelText('Connect Wallet')).toBeTruthy();
  });
});
