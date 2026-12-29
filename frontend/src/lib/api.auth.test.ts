import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError, UserDTO } from './api';
import { useAuthStore } from '../store/useAuthStore';

const MOCK_USER: UserDTO = {
  id: 'user-1',
  username: 'amir',
  email: 'amir@finflow.ir',
  full_name: 'Amir',
  currency_preference: 'k-toman',
  is_active: true,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('SEC-04 Cookie Auth & Single-Flight Refresh', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ user: null, isAuthenticated: false, isAuthChecking: false });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sends credentials: include on both request() and fetchTransactionsWithMeta() without Bearer header', async () => {
    localStorage.setItem('finflow_token', 'legacy-should-never-be-sent');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/transactions/')) {
        return jsonResponse([], 200, { 'X-Total-Count': '0' });
      }
      return jsonResponse([]);
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await Promise.all([api.getAccounts(), api.getTransactions({ limit: 10 })]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
      expect(init?.credentials).toBe('include');
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.Authorization).toBeUndefined();
      expect(headers.authorization).toBeUndefined();
    }
  });

  it('deduplicates 14 concurrent 401 boot calls + api.auth.refresh() into exactly 1 refresh request', async () => {
    let refreshed = false;
    let refreshCalls = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/auth/refresh') {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        refreshed = true;
        return jsonResponse({
          access_token: 'rotated-access',
          token_type: 'bearer',
          user: MOCK_USER,
        });
      }
      if (!refreshed) {
        return jsonResponse({ detail: 'expired' }, 401);
      }
      if (url.includes('/transactions/')) {
        return jsonResponse([], 200, { 'X-Total-Count': '0' });
      }
      return jsonResponse({ ok: true });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const results = await Promise.all([
      api.getAccounts(),
      api.getCategories(),
      api.getTransactions({ limit: 50 }),
      api.getBalanceSheet(),
      api.getAnalyticsOverview(),
      api.getDebts(),
      api.getBudgets(),
      api.getBudgetRunway(),
      api.getSankey(),
      api.getJalaliHeatmap(),
      api.getCumulativeBurn(),
      api.getOutliers(),
      api.getCategoryDonut(),
      api.getAlerts(),
      api.auth.refresh(),
    ]);

    expect(refreshCalls).toBe(1);
    expect(results).toHaveLength(15);
    expect(results[14]).toEqual(
      expect.objectContaining({ user: MOCK_USER })
    );
  });

  it('never retries /auth/* endpoints on 401 and does not dispatch finflow:unauthorized', async () => {
    const unauthorizedHandler = vi.fn();
    window.addEventListener('finflow:unauthorized', unauthorizedHandler);

    const fetchMock = vi.fn(async () => jsonResponse({ detail: 'invalid' }, 401));
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      api.auth.login({ identifier: 'amir', password: 'wrong' })
    ).rejects.toBeInstanceOf(ApiError);
    await expect(api.auth.me()).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(unauthorizedHandler).not.toHaveBeenCalled();

    window.removeEventListener('finflow:unauthorized', unauthorizedHandler);
  });

  it('checkAuth consumes AuthResponse.user directly from refresh without extra /auth/me call and purges finflow_token', async () => {
    localStorage.setItem('finflow_token', 'legacy-token');
    const calls: string[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ detail: 'expired' }, 401);
      }
      if (url === '/api/v1/auth/refresh') {
        return jsonResponse({
          access_token: 'new-tok',
          token_type: 'bearer',
          user: MOCK_USER,
        });
      }
      return jsonResponse({});
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await useAuthStore.getState().checkAuth();

    expect(calls).toEqual(['/api/v1/auth/me', '/api/v1/auth/refresh']);
    expect(localStorage.getItem('finflow_token')).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.id).toBe(MOCK_USER.id);
  });

  it('logout clears local state and purges finflow_token even when network fails', async () => {
    localStorage.setItem('finflow_token', 'legacy-token');
    localStorage.setItem('finflow_user', JSON.stringify(MOCK_USER));
    useAuthStore.setState({ user: MOCK_USER, isAuthenticated: true, isAuthChecking: false });

    global.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;

    await useAuthStore.getState().logout();

    expect(localStorage.getItem('finflow_token')).toBeNull();
    expect(localStorage.getItem('finflow_user')).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
