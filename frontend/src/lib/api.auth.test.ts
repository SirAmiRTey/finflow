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

  it('forwards Idempotency-Key header on all 6 financial POST helpers and AbortSignal on GETs', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const controller = new AbortController();
    await api.auth.config(controller.signal);
    await api.getAccounts(controller.signal);
    await api.getTransactions({ search: 'REF-1', category_id: 'cat-1' }, controller.signal);

    await api.createTransaction(
      {
        transaction_date: '2026-04-04',
        description: 'Direct Entry',
        entries: [
          { account_id: 'a1', entry_type: 'DEBIT', amount_irr: 1000 },
          { account_id: 'a2', entry_type: 'CREDIT', amount_irr: 1000 },
        ],
      },
      { idempotencyKey: 'key-create-tx' }
    );
    await api.createQuickEntry(
      { amount_ktoman: 50, type: 'EXPENSE', account_id: 'a1', description: 'Quick' },
      { idempotencyKey: 'key-quick' }
    );
    await api.parseAndCreateSMS({ raw_sms: 'bank sms body' }, { idempotencyKey: 'key-sms' });
    await api.createDebt(
      { contact_name: 'Ali', type: 'RECEIVABLE', amount_ktoman: 100, bank_account_id: 'a1' },
      { idempotencyKey: 'key-debt' }
    );
    await api.topupDebt(
      'debt-1',
      { additional_amount_ktoman: 25, bank_account_id: 'a1' },
      { idempotencyKey: 'key-topup' }
    );
    await api.settleDebt(
      'debt-1',
      { amount_ktoman: 25, bank_account_id: 'a1' },
      { idempotencyKey: 'key-settle' }
    );

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe('/api/v1/auth/config');
    expect(calls[0][1].signal).toBe(controller.signal);
    expect(calls[1][1].signal).toBe(controller.signal);
    expect(calls[2][0]).toContain('search=REF-1');
    expect(calls[2][0]).toContain('category_id=cat-1');
    expect(calls[2][1].signal).toBe(controller.signal);

    const expectedKeys = [
      'key-create-tx',
      'key-quick',
      'key-sms',
      'key-debt',
      'key-topup',
      'key-settle',
    ];
    for (let i = 0; i < expectedKeys.length; i += 1) {
      const headers = (calls[3 + i][1]?.headers ?? {}) as Record<string, string>;
      expect(headers['Idempotency-Key']).toBe(expectedKeys[i]);
    }
  });
});
