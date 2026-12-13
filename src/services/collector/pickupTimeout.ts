// Stop waiting for a stalled operation. Only the caller applies its result.
// Writes can still commit, so retries must always reconcile with the server.
export async function withPickupTimeout<T>(operation: PromiseLike<T>, milliseconds = 30000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Pickup request timed out. Please retry.')), milliseconds);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
