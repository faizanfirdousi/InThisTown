import { z } from 'zod';
import { INSTITUTIONS } from './forms.ts';
import type { Institution } from './forms.ts';

export * from './forms.ts';
/** What the ruler may send in to change how the town is governed. */
const choice = (k: Institution) => z.enum(INSTITUTIONS[k].options.map(o => o.id) as [string, ...string[]]).optional();
export const Reform = z.strictObject({ rule: choice('rule'), court: choice('court'), press: choice('press'), owners: choice('owners'), school: choice('school'), faith: choice('faith'), support: choice('support') });
