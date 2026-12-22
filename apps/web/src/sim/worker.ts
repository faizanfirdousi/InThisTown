import { runPair } from '@inthistown/engine';
import type { PairJob } from '@inthistown/engine';

self.onmessage = (e: MessageEvent<PairJob>) => { self.postMessage(runPair(e.data)); };
