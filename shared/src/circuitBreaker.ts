/**
 * Simple circuit breaker + retry for inter-service HTTP calls (Task 5).
 */
export class CircuitBreaker {
  private failures = 0;
  private state: 'closed' | 'open' | 'half-open' = 'closed';
  private openedAt = 0;

  constructor(
    public readonly name: string,
    private readonly failureThreshold = 5,
    private readonly resetTimeoutMs = 30_000,
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.openedAt < this.resetTimeoutMs) {
        throw new Error(`Circuit breaker [${this.name}] is OPEN`);
      }
      this.state = 'half-open';
    }

    try {
      const result = await fn();
      this.failures = 0;
      this.state = 'closed';
      return result;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold) {
        this.state = 'open';
        this.openedAt = Date.now();
        console.warn(`[circuit-breaker] ${this.name} opened after ${this.failures} failures`);
      }
      throw err;
    }
  }
}

const breakers = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(name: string): CircuitBreaker {
  if (!breakers.has(name)) {
    breakers.set(name, new CircuitBreaker(name));
  }
  return breakers.get(name)!;
}

export async function resilientFetch(
  url: string,
  init?: RequestInit,
  breakerName = 'http-default',
): Promise<Response> {
  const breaker = getCircuitBreaker(breakerName);
  return breaker.execute(async () => {
    let lastError: Error | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, init);
        if (res.status >= 500) {
          throw new Error(`HTTP ${res.status} from ${url}`);
        }
        return res;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        }
      }
    }
    throw lastError ?? new Error(`fetch failed: ${url}`);
  });
}
