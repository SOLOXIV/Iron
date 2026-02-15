/** Rejects after ms if the promise hasn't resolved. Prevents infinite loading when requests hang. */
export function withTimeout<T>(promise: Promise<T>, ms: number, message = 'Request timeout'): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(message)), ms)
    ),
  ]);
}
