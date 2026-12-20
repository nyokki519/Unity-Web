// Coalesce overlapping refresh requests without returning a stale in-flight result.
// Any refresh requested while a request is running guarantees one subsequent read.
export function createQueuedRefresh(run, isActive = () => true) {
  let inFlight = null;
  let queued = false;
  function refresh() {
    if (!isActive()) return Promise.resolve(null);
    if (inFlight) { queued = true; return inFlight; }
    let current;
    const cycle = async () => {
      let result;
      do { queued = false; result = await run(); } while (queued && isActive());
      return result;
    };
    current = cycle().finally(async () => {
      if (inFlight === current) inFlight = null;
      if (queued && isActive()) { queued = false; await refresh(); }
    });
    inFlight = current;
    return current;
  }
  return refresh;
}
