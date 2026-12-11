import React from 'react';
import { render } from '@testing-library/react-native';
import HomeScreen from '../HomeScreen';

describe('HomeScreen', () => {
  it('renders its welcome content', () => {
    const { getByText } = render(<HomeScreen />);
    expect(getByText('Amana Mobile')).toBeTruthy();
    expect(getByText('Getting Started')).toBeTruthy();
  });
});
