/* eslint-disable no-undef */
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import OnboardingScreen, { ONBOARDING_COMPLETED_KEY } from '../OnboardingScreen';

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn().mockResolvedValue(null),
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ reset: jest.fn() }),
}));

describe('OnboardingScreen', () => {
  const mockOnDone = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the first slide on mount', () => {
    const { getByText } = render(<OnboardingScreen onDone={mockOnDone} />);
    expect(getByText('What is AgriSure')).toBeTruthy();
  });

  it('renders a Skip button', () => {
    const { getByLabelText } = render(<OnboardingScreen onDone={mockOnDone} />);
    expect(getByLabelText('Skip onboarding')).toBeTruthy();
  });

  it('calls onDone and saves seen flag when Skip is pressed', async () => {
    const { getByLabelText } = render(<OnboardingScreen onDone={mockOnDone} />);
    fireEvent.press(getByLabelText('Skip onboarding'));
    await waitFor(() => {
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(ONBOARDING_COMPLETED_KEY, 'true');
      expect(mockOnDone).toHaveBeenCalledTimes(1);
    });
  });

  it('shows Get Started on the last slide', () => {
    const { getByText, getAllByLabelText } = render(<OnboardingScreen onDone={mockOnDone} />);
    // Advance through all three slides.
    const nextButton = getAllByLabelText('Next slide')[0];
    fireEvent.press(nextButton);
    fireEvent.press(nextButton);
    expect(getByText('Get started')).toBeTruthy();
  });

  it('calls onDone and saves seen flag when Get Started is pressed', async () => {
    const { getByLabelText, getByText } = render(<OnboardingScreen onDone={mockOnDone} />);
    // advance to last slide
    for (let i = 0; i < 2; i++) {
      fireEvent.press(getByLabelText('Next slide'));
    }
    fireEvent.press(getByText('Get started'));
    await waitFor(() => {
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(ONBOARDING_COMPLETED_KEY, 'true');
      expect(mockOnDone).toHaveBeenCalledTimes(1);
    });
  });
});
