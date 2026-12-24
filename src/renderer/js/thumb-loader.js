// Gallery thumbnails on demand: requests are grouped into small batches (newest first, so what
// is on screen now wins over what was scrolled past) and kept in a size-limited LRU cache.

export class ThumbLoader {
  /** @param fetchBatch async (ids) => ({ [id]: dataUrl | null }) */
  constructor(fetchBatch, { batchSize = 24, maxChars = 48 * 1024 * 1024 } = {}) {
    this.fetchBatch = fetchBatch;
    this.batchSize = batchSize;
    this.maxChars = maxChars;
    this.cache = new Map();   // id -> data URL, least recently used first
    this.chars = 0;
    this.waiting = new Map(); // id -> { promise, resolve }, not sent yet
    this.inflight = new Map();
    this.running = false;
  }

  get(id) {
    const url = this.cache.get(id);
    if (!url) return null;
    this.cache.delete(id);
    this.cache.set(id, url);
    return url;
  }

  set(id, url) {
    this.forget(id);
    if (!url) return;
    this.cache.set(id, url);
    this.chars += url.length;
    for (const old of this.cache.keys()) {
      if (this.chars <= this.maxChars || old === id) break;
      this.forget(old);
    }
  }

  forget(id) {
    const url = this.cache.get(id);
    if (url === undefined) return;
    this.chars -= url.length;
    this.cache.delete(id);
  }

  /** Drops thumbnails of pictures that are no longer in the gallery. */
  retain(ids) {
    for (const id of [...this.cache.keys()]) if (!ids.has(id)) this.forget(id);
  }

  /** Resolves with a data URL, or null when there is none or it could not be read. */
  load(id) {
    const cached = this.get(id);
    if (cached) return Promise.resolve(cached);
    const busy = this.inflight.get(id) || this.waiting.get(id);
    if (busy) return busy.promise;
    const entry = {};
    entry.promise = new Promise((resolve) => { entry.resolve = resolve; });
    this.waiting.set(id, entry);
    if (!this.running) {
      this.running = true;
      queueMicrotask(() => this._run());
    }
    return entry.promise;
  }

  async _run() {
    while (this.waiting.size) {
      const batch = [...this.waiting].slice(-this.batchSize).reverse();
      for (const [id, entry] of batch) { this.waiting.delete(id); this.inflight.set(id, entry); }
      let res = null;
      try { res = await this.fetchBatch(batch.map(([id]) => id)); } catch (e) { console.warn('Gallery thumbnails failed to load:', e); }
      for (const [id, entry] of batch) {
        const url = res?.[id] || null;
        if (url) this.set(id, url);
        this.inflight.delete(id);
        entry.resolve(url);
      }
    }
    this.running = false;
  }
}
