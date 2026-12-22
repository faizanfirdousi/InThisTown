import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { MindStopped } from '@inthistown/civilization';

export class BudgetSpent extends MindStopped {}
const today = () => new Date().toISOString().slice(0, 10);

/** A hard daily limit in dollars, kept on disk so that a restart can't forget what was spent.
    The worst case of every call is set aside before it is sent, so the limit can't be overshot by calls in flight. */
export class Budget {
  readonly limit: number; private file: string; private day = today(); private spent = 0; private held = 0; total = 0;
  constructor(limit: number, file: string) {
    this.limit = limit; this.file = file;
    if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) {
      const [day, usd] = line.split(' '), n = Number(usd); if (!day || !Number.isFinite(n)) continue;
      this.total += n; if (day === this.day) this.spent += n;
    }
  }
  private roll(): void { if (this.day !== today()) { this.day = today(); this.spent = 0; } }
  get used(): number { this.roll(); return this.spent; }
  hold(worst: number): void { this.roll(); if (this.spent + this.held + worst > this.limit) throw new BudgetSpent(`Today’s AI budget of $${this.limit} is used up. The town goes on tomorrow, or when the budget is raised.`); this.held += worst; }
  settle(worst: number, real: number): void { this.roll(); this.held = Math.max(0, this.held - worst); this.spent += real; this.total += real; if (real > 0) appendFileSync(this.file, `${this.day} ${real.toFixed(8)}\n`); }
}
