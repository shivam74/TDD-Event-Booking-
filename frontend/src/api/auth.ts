import type { AuthResponse, User } from '../types/api';
import { apiRequest } from './client';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export const authApi = {
  login(payload: LoginPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
      token: null,
    });
  },

  register(payload: RegisterPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
      token: null,
    });
  },

  me(token?: string | null): Promise<{ user: User }> {
    return apiRequest<{ user: User }>('/api/auth/me', { token });
  },
};
