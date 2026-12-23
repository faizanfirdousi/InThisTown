/* Small helpers for the words people see. */
export const text = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);
/** Codes are for the town's own bookkeeping. If one slips into someone's words, people see plain language. */
export const plain = (s: string) => s.replace(/\s*\(L\d+\)/g, '').replace(/\b(?:(?:this|that|the|decree|rule|law) )*L\d+\b(?: (?:decree|rule|law)\b)?/gi, m => /^[A-Z][a-z]/.test(m) ? 'The new rule' : 'the new rule').replace(/^the new/, 'The new');
export const crowns = (n: number): string => `${n} ${n === 1 ? 'coin' : 'coins'}`;
