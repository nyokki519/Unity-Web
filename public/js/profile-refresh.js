// Coalesce overlapping refresh requests and ensure every waiter receives the final read.
// A queued manual refresh also retries if the automatic poll fails transiently.
export function createQueuedRefresh(run, isActive = () => true) {
  let inFlight = null;
  let queued = false;

  function refresh() {
    if (!isActive()) return Promise.resolve(null);
    if (inFlight) {
      queued = true;
      return inFlight;
    }

    let current;
    current = (async () => {
      try {
        let result;
        while (isActive()) {
          queued = false;
          try {
            result = await run();
          } catch (error) {
            if (queued && isActive()) continue;
            throw error;
          }
          if (!queued || !isActive()) return result;
        }
        return result;
      } finally {
        if (inFlight === current) inFlight = null;
        // Cover a refresh requested at the edge of completion as well.
        if (queued && isActive()) {
          queued = false;
          return await refresh();
        }
      }
    })();
    inFlight = current;
    return current;
  }

  return refresh;
}
