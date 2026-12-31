
import type {
  ClustersData,
  CooccurrenceData,
  FullStatsData,
  GameDescription,
  GeneratorResult,
  HistoryResponse,
  MonteCarloResult,
  OverviewData,
} from './types';

// Em produção, utiliza /megasena/api.
// Localmente, utiliza /api, preservando o proxy do Vite.
const API_BASE = import.meta.env.PROD
  ? '/megasena/api'
  : '/api';

const pendingRequests = new Map<string, Promise<unknown>>();
const FRONTEND_CACHE_PREFIX = 'mega-analytics-api-cache:';

export function readCachedApi<T>(url: string): T | null {
  try {
    const raw = localStorage.getItem(`${FRONTEND_CACHE_PREFIX}${url}`);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { data: T };
    return entry.data;
  } catch {
    return null;
  }
}

export function readCachedApiUpdatedAt(url: string): string | null {
  try {
    const raw = localStorage.getItem(`${FRONTEND_CACHE_PREFIX}${url}`);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { savedAt?: number };
    return entry.savedAt ? new Date(entry.savedAt).toLocaleString('pt-BR') : null;
  } catch {
    return null;
  }
}

function writeCachedApi(url: string, data: unknown) {
  try {
    localStorage.setItem(
      `${FRONTEND_CACHE_PREFIX}${url}`,
      JSON.stringify({ data, savedAt: Date.now() }),
    );
  } catch {
    // O cache local é opcional.
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const finalUrl = `${API_BASE}${url.replace(/^\/api/, '')}`;
  const key = `${finalUrl}:${init?.method ?? 'GET'}`;
  const existing = pendingRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const execute = (async () => {
    const res = await fetch(finalUrl, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
      cache: 'no-store',
    });

    if (!res.ok) {
      let msg = `Erro HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body.detail) msg = body.detail;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }

    const data = await res.json() as T;
    if ((init?.method ?? 'GET') === 'GET') writeCachedApi(url, data);
    return data;
  })();

  pendingRequests.set(key, execute);
  try {
    return await execute;
  } finally {
    pendingRequests.delete(key);
  }
}

export const api = {
  overview: () => request<OverviewData>('/api/overview'),

  fullStats: () => request<FullStatsData>('/api/stats/full'),

  cooccurrence: () => request<CooccurrenceData>('/api/stats/cooccurrence'),

  clusters: () => request<ClustersData>('/api/stats/clusters'),

  history: () => request<HistoryResponse>('/api/history/analyses'),

  sync: () =>
    request<{
      sync: Record<string, unknown>;
      validation: {
        is_valid: boolean;
        total_contests: number;
      };
    }>('/api/sync', {
      method: 'POST',
    }),

  runMonteCarlo: (n_draws: number, seed: number) =>
    request<MonteCarloResult>('/api/simulation/monte-carlo', {
      method: 'POST',
      body: JSON.stringify({ n_draws, seed }),
    }),

  generateGames: (payload: Record<string, unknown>) =>
    request<GeneratorResult>('/api/generator/games', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  compare: (dezenas: number[]) =>
    request<GameDescription>('/api/compare', {
      method: 'POST',
      body: JSON.stringify({ dezenas }),
    }),
};
