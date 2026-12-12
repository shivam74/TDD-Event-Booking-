import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { authApi } from '../api/auth';
import { ApiError } from '../api/client';
import { RegisterPage } from './RegisterPage';
import { renderWithProviders } from '../test/renderWithProviders';

describe('RegisterPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('validates weak passwords and registers a new user cleanly', async () => {
    const user = userEvent.setup();
    const registerSpy = vi.spyOn(authApi, 'register').mockResolvedValue({
      token: 'new-jwt-token',
      user: {
        id: 'u1',
        name: 'Grace Hopper',
        email: 'grace@example.com',
        role: 'USER',
      },
    });

    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/" element={<div>Events Home</div>} />
      </Routes>,
      { initialEntries: ['/register'] },
    );

    await user.type(screen.getByLabelText(/full name/i), 'Grace Hopper');
    await user.type(screen.getByLabelText(/email/i), 'grace@example.com');
    await user.type(screen.getByLabelText(/password/i), 'weak');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        password: 'Password123',
      });
    });
    expect(await screen.findByText('Events Home')).toBeInTheDocument();
  });

  it('displays backend duplicate email conflict error', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'register').mockRejectedValue(
      new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists'),
    );

    renderWithProviders(<RegisterPage />, { initialEntries: ['/register'] });

    await user.type(screen.getByLabelText(/full name/i), 'Grace Hopper');
    await user.type(screen.getByLabelText(/email/i), 'grace@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists',
    );
  });
});
