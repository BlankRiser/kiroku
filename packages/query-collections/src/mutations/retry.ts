export interface RetryOptions {
  delayMs?: number;
  maxAttempts?: number;
}

export function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 2;
  const delayMs = options.delayMs ?? 350;

  const runAttempt = async (attemptIndex: number): Promise<T> => {
    try {
      return await operation();
    } catch (error) {
      if (attemptIndex >= maxAttempts - 1) {
        throw error;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, delayMs * (attemptIndex + 1))
      );
      return runAttempt(attemptIndex + 1);
    }
  };

  return runAttempt(0);
}
