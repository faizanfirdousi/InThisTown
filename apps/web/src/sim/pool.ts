import type { PairJob, PairResult } from '@inthistown/engine';

/** Runs pairs of towns on every spare core, so the live town never stutters. Results come back in
    the order the jobs were given, whichever worker finishes first. */
export function runPairs(jobs: PairJob[], progress: (done: number, total: number) => void, signal: AbortSignal): Promise<PairResult[]> {
  return new Promise((resolve, reject) => {
    const size = Math.min(jobs.length, 8, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    const out = new Array<PairResult>(jobs.length), workers: Worker[] = [];
    let next = 0, done = 0;
    const stop = () => { for (const w of workers) w.terminate(); signal.removeEventListener('abort', cancel); };
    const cancel = () => { stop(); reject(new DOMException('Cancelled', 'AbortError')); };
    if (signal.aborted) return cancel();
    if (!jobs.length) return resolve(out);
    signal.addEventListener('abort', cancel);
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      let current = -1;
      const feed = () => { if (next < jobs.length) { current = next++; w.postMessage(jobs[current]); } };
      w.onmessage = (e: MessageEvent<PairResult>) => {
        out[current] = e.data; done++; progress(done, jobs.length);
        if (done === jobs.length) { stop(); resolve(out); } else feed();
      };
      w.onerror = e => { stop(); reject(new Error(e.message || 'A test town failed to run')); };
      workers.push(w); feed();
    }
  });
}
