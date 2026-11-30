import type {
  AuthResponse,
  LoginRequest,
  OnboardingRequest,
  ResetPasswordRequest,
  SignupRequest,
  SignupResponse,
  UserDto,
  VerifyEmailRequest,
} from '@wayside/shared';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiRequest, configureApiAuth } from '../lib/api';
import { secureSession } from '../lib/secureSession';

export type AuthStatus = 'loading' | 'unreachable' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: AuthStatus;
  user: UserDto | null;
  signUp: (req: SignupRequest) => Promise<SignupResponse>;
  verifyEmail: (req: VerifyEmailRequest) => Promise<void>;
  resendCode: (email: string) => Promise<void>;
  signIn: (req: LoginRequest) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (req: ResetPasswordRequest) => Promise<void>;
  completeOnboarding: (req: OnboardingRequest) => Promise<void>;
  isUsernameAvailable: (username: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds the session (DESIGN.md §10.2): access token in memory, refresh token
 * in secure storage. Restores the session on launch, and refreshes it at most
 * once at a time when the API says the access token has expired.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<UserDto | null>(null);
  const accessToken = useRef<string | null>(null);
  const refreshing = useRef<Promise<string | null> | null>(null);

  const apply = useCallback(async (res: AuthResponse) => {
    accessToken.current = res.accessToken;
    await secureSession.set(res.refreshToken);
    setUser(res.user);
    setStatus('signedIn');
  }, []);

  const clearLocal = useCallback(async () => {
    accessToken.current = null;
    await secureSession.clear();
    setUser(null);
    setStatus('signedOut');
  }, []);

  /** Single-flight refresh: concurrent 401s share one rotation, so the refresh token isn't replayed. */
  const refresh = useCallback((): Promise<string | null> => {
    refreshing.current ??= (async () => {
      try {
        const refreshToken = await secureSession.get();
        if (!refreshToken) return null;
        const res = await apiRequest<AuthResponse>('/auth/refresh', { method: 'POST', body: { refreshToken } });
        await apply(res);
        return res.accessToken;
      } catch (e) {
        if (e instanceof ApiError && e.code === 'NETWORK') throw e;
        await clearLocal();
        return null;
      } finally {
        refreshing.current = null;
      }
    })();
    return refreshing.current;
  }, [apply, clearLocal]);

  const bootstrap = useCallback(async () => {
    setStatus('loading');
    try {
      const token = await refresh();
      if (!token) setStatus('signedOut');
    } catch {
      setStatus('unreachable');
    }
  }, [refresh]);

  useEffect(() => {
    configureApiAuth({ getAccessToken: () => accessToken.current, refresh: () => refresh().catch(() => null) });
    void bootstrap();
  }, [bootstrap, refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signUp: (req) => apiRequest<SignupResponse>('/auth/signup', { method: 'POST', body: req }),
      verifyEmail: async (req) => apply(await apiRequest<AuthResponse>('/auth/verify-email', { method: 'POST', body: req })),
      resendCode: (email) => apiRequest<void>('/auth/verify-email/resend', { method: 'POST', body: { email } }),
      signIn: async (req) => apply(await apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: req })),
      forgotPassword: (email) => apiRequest<void>('/auth/password/forgot', { method: 'POST', body: { email } }),
      resetPassword: async (req) => apply(await apiRequest<AuthResponse>('/auth/password/reset', { method: 'POST', body: req })),
      completeOnboarding: async (req) => {
        setUser(await apiRequest<UserDto>('/me/onboarding', { method: 'POST', body: req, auth: true }));
      },
      isUsernameAvailable: async (username) =>
        (await apiRequest<{ available: boolean }>(`/users/username-available?username=${encodeURIComponent(username)}`, { auth: true }))
          .available,
      signOut: async () => {
        const refreshToken = await secureSession.get();
        if (refreshToken) {
          await apiRequest<void>('/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => undefined);
        }
        await clearLocal();
      },
      retry: () => void bootstrap(),
    }),
    [status, user, apply, clearLocal, bootstrap],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
