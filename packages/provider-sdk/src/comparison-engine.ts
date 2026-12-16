import type { CreateSearchDto } from '@sutra/contracts';
import type { NormalizedProviderQuote, ProviderAdapter } from './types';

export type ComparisonSortBy = 'CHEAPEST' | 'FASTEST_PICKUP' | 'SHORTEST_JOURNEY' | 'VEHICLE_CLASS';

export interface ProviderExecutionReport {
  providerCode: string;
  providerName: string;
  mode: string;
  status: 'OK' | 'TIMEOUT' | 'ERROR' | 'SKIPPED_TERMS' | 'UNAVAILABLE';
  latencyMs: number;
  resultCount: number;
  message?: string;
}

export interface ComparisonEngineResult {
  /** Quotes from providers whose terms explicitly allow competitive comparison */
  comparableQuotes: NormalizedProviderQuote[];
  /** Providers that only allow external handoff or prohibit side-by-side comparison */
  externalHandoffs: NormalizedProviderQuote[];
  /** Transparent per-provider execution diagnostics */
  providerReports: ProviderExecutionReport[];
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('PROVIDER_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Terms-compliant parallel search and comparison engine.
 * Enforces legal boundaries: providers with allowsCompetitiveComparison === false
 * are NEVER mixed into comparative rankings and are separated into externalHandoffs.
 */
export class ComparisonEngine {
  async execute(
    adapters: readonly ProviderAdapter[],
    input: CreateSearchDto,
    sortBy: ComparisonSortBy = 'CHEAPEST',
  ): Promise<ComparisonEngineResult> {
    const reports: ProviderExecutionReport[] = [];
    const comparable: NormalizedProviderQuote[] = [];
    const handoffs: NormalizedProviderQuote[] = [];

    const eligible = adapters.filter((adapter) =>
      adapter.descriptor.categories.includes(input.categoryCode),
    );

    const settled = await Promise.all(
      eligible.map(async (adapter) => {
        const started = Date.now();
        if (adapter.descriptor.mode === 'UNAVAILABLE') {
          reports.push({
            providerCode: adapter.descriptor.code,
            providerName: adapter.descriptor.displayName,
            mode: adapter.descriptor.mode,
            status: 'UNAVAILABLE',
            latencyMs: 0,
            resultCount: 0,
            message: 'Provider integration currently unavailable pending commercial agreement.',
          });
          return;
        }

        try {
          const quotes = await withTimeout(adapter.search(input), adapter.descriptor.timeoutMs);
          const latencyMs = Date.now() - started;

          let allowedCount = 0;
          for (const q of quotes) {
            if (
              adapter.descriptor.capabilities.allowsCompetitiveComparison &&
              q.allowsCompetitiveComparison &&
              q.mode !== 'DEEPLINK'
            ) {
              comparable.push(q);
              allowedCount++;
            } else {
              handoffs.push({ ...q, allowsCompetitiveComparison: false });
            }
          }

          reports.push({
            providerCode: adapter.descriptor.code,
            providerName: adapter.descriptor.displayName,
            mode: adapter.descriptor.mode,
            status:
              adapter.descriptor.capabilities.allowsCompetitiveComparison
                ? 'OK'
                : 'SKIPPED_TERMS',
            latencyMs,
            resultCount: quotes.length,
            message:
              adapter.descriptor.capabilities.allowsCompetitiveComparison
                ? `Returned ${allowedCount} comparable option(s).`
                : 'Excluded from competitive ranking per provider terms; shown as external handoff.',
          });
        } catch (err) {
          const latencyMs = Date.now() - started;
          const isTimeout = err instanceof Error && err.message === 'PROVIDER_TIMEOUT';
          reports.push({
            providerCode: adapter.descriptor.code,
            providerName: adapter.descriptor.displayName,
            mode: adapter.descriptor.mode,
            status: isTimeout ? 'TIMEOUT' : 'ERROR',
            latencyMs,
            resultCount: 0,
            message: isTimeout
              ? `Timed out after ${adapter.descriptor.timeoutMs}ms`
              : err instanceof Error
                ? err.message
                : 'Unknown adapter error',
          });
        }
      }),
    );

    void settled;

    comparable.sort((a, b) => {
      switch (sortBy) {
        case 'FASTEST_PICKUP':
          return (a.pickupEtaMinutes ?? 9999) - (b.pickupEtaMinutes ?? 9999) || a.amountMinor - b.amountMinor;
        case 'SHORTEST_JOURNEY':
          return (
            (a.estimatedDurationMinutes ?? 9999) - (b.estimatedDurationMinutes ?? 9999) ||
            a.amountMinor - b.amountMinor
          );
        case 'VEHICLE_CLASS':
          return a.vehicleOrProductClass.localeCompare(b.vehicleOrProductClass) || a.amountMinor - b.amountMinor;
        case 'CHEAPEST':
        default:
          return a.amountMinor - b.amountMinor;
      }
    });

    return {
      comparableQuotes: comparable,
      externalHandoffs: handoffs,
      providerReports: reports,
    };
  }
}
