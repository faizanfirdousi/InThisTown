/* The groups people belong to and the work they do. The religions are real. The peoples and classes are invented. */
import type { Place } from './mind.ts';

export interface Folk { name: string; share: number; about: string }
/** `about` is what everyone in town knows. It describes and doesn't judge. */
/** Real religions, described in one neutral line each. The shares are those of this town, not of the world. */
export const FAITHS: Folk[] = [
  { name: 'Christianity', share: 0.24, about: 'they believe in one God and follow Jesus. Many go to church on Sunday' },
  { name: 'Islam', share: 0.2, about: 'they believe in one God, and that Muhammad is his prophet. Many pray five times a day' },
  { name: 'Hinduism', share: 0.15, about: 'they pray to God in many forms. Many light a lamp and pray at home' },
  { name: 'Buddhism', share: 0.1, about: 'they follow the teachings of the Buddha. Many meditate' },
  { name: 'Judaism', share: 0.07, about: 'they believe in one God and follow the Torah. Many rest on Saturday' },
  { name: 'Sikhism', share: 0.07, about: 'they believe in one God and follow the teachings of the Gurus. They share free meals with everyone' },
  { name: 'no faith', share: 0.17, about: 'they follow no religion' },
];
/** What a rule, or a person, may call the followers. */
export const BELIEVERS: Record<string, string> = { Christianity: 'Christians', Islam: 'Muslims', Hinduism: 'Hindus', Buddhism: 'Buddhists', Judaism: 'Jews', Sikhism: 'Sikhs' };
export const PEOPLES: Folk[] = [
  { name: 'Valley people', share: 0.5, about: 'the biggest group. Everyone uses their language in public' },
  { name: 'Hill people', share: 0.22, about: 'their families came from the hills long ago. They have their own songs, food and accent' },
  { name: 'Coast people', share: 0.18, about: 'their families came from the coast to trade. They speak their own language at home' },
  { name: 'First people', share: 0.1, about: 'they lived here before anyone else. Only a few are left' },
];
/** Birth ranks are inherited. By old custom they decide who marries whom and who gets which work. No law says so. */
export const RANKS: Folk[] = [
  { name: 'Upper class', share: 0.12, about: 'old rich families who own land' },
  { name: 'Middle class', share: 0.33, about: 'families with skilled jobs or office jobs' },
  { name: 'Working class', share: 0.37, about: 'families who worked on other people’s land' },
  { name: 'Lowest class', share: 0.18, about: 'families who were given the dirtiest jobs. Some people still refuse to eat with them' },
];

export type Job = 'farmer' | 'works' | 'builder' | 'market' | 'tavern' | 'cleaner' | 'driver' | 'banker' | 'artist' | 'lawyer' | 'doctor' | 'nurse' | 'teacher' | 'judge' | 'police' | 'soldier' | 'official' | 'editor' | 'cleric' | 'student' | 'retired' | 'none';
type Spot = Exclude<Place, 'jail'>;
/** The order is who comes first when a town is too small for everyone. `share` of the town, at least `min` people. `pay` is per half day, compared with ordinary pay. `makes` is food for the town per half day.
    `rank` pulls: above 0 the job goes more often to high birth ranks, below 0 to low ones. */
export interface Trade { title: string; does: string; place: Spot; public: boolean; pay: number; makes: number; min: number; share: number; rank: number; learned?: boolean }
export const TRADES: Record<Job, Trade> = {
  official: { title: 'official', does: 'are an official on the town council', place: 'hall', public: true, pay: 1.7, makes: 0, min: 2, share: 0.02, rank: 2, learned: true },
  police: { title: 'police officer', does: 'are a police officer', place: 'square', public: true, pay: 1.2, makes: 0, min: 2, share: 0.045, rank: 0 },
  farmer: { title: 'farmer', does: 'work on the farm, growing the town’s food', place: 'farm', public: false, pay: 0.8, makes: 5, min: 3, share: 0.14, rank: -1 },
  editor: { title: 'newspaper editor', does: 'edit the Town News, the town hall’s newspaper', place: 'hall', public: true, pay: 1.3, makes: 0, min: 1, share: 0, rank: 1, learned: true },
  judge: { title: 'judge', does: 'are the judge at the town court', place: 'court', public: true, pay: 1.9, makes: 0, min: 1, share: 0, rank: 2, learned: true },
  cleric: { title: 'faith leader', does: 'lead prayers at the prayer house, for people of your religion', place: 'temple', public: false, pay: 1, makes: 0, min: 3, share: 0.02, rank: 0, learned: true },
  doctor: { title: 'doctor', does: 'are the doctor at the clinic', place: 'clinic', public: true, pay: 1.9, makes: 0, min: 1, share: 0.01, rank: 2, learned: true },
  nurse: { title: 'nurse', does: 'are a nurse at the clinic', place: 'clinic', public: true, pay: 1, makes: 0, min: 1, share: 0.025, rank: 0, learned: true },
  teacher: { title: 'teacher', does: 'teach at the school', place: 'school', public: true, pay: 1.2, makes: 0, min: 2, share: 0.025, rank: 1, learned: true },
  lawyer: { title: 'lawyer', does: 'are a lawyer and defend people in court', place: 'court', public: false, pay: 1.7, makes: 0, min: 1, share: 0.01, rank: 2, learned: true },
  banker: { title: 'banker', does: 'run the town’s bank from the market', place: 'market', public: false, pay: 1.9, makes: 0, min: 1, share: 0, rank: 2, learned: true },
  works: { title: 'factory worker', does: 'make goods at the factory', place: 'work', public: false, pay: 1, makes: 0.4, min: 3, share: 0.13, rank: -1 },
  market: { title: 'shopkeeper', does: 'run a shop at the market', place: 'market', public: false, pay: 1.2, makes: 0.8, min: 2, share: 0.075, rank: 0 },
  builder: { title: 'builder', does: 'build and repair houses', place: 'work', public: false, pay: 1.1, makes: 0, min: 1, share: 0.05, rank: -1 },
  tavern: { title: 'pub worker', does: 'work at the pub', place: 'tavern', public: false, pay: 0.8, makes: 0.6, min: 1, share: 0.035, rank: 0 },
  cleaner: { title: 'cleaner', does: 'clean streets and other people’s houses', place: 'hall', public: true, pay: 0.6, makes: 0, min: 1, share: 0.05, rank: -4 },
  driver: { title: 'cart driver', does: 'drive a cart and carry goods', place: 'market', public: false, pay: 0.9, makes: 0.8, min: 1, share: 0.03, rank: -1 },
  soldier: { title: 'soldier', does: 'are a soldier who guards the town', place: 'square', public: true, pay: 1, makes: 0, min: 1, share: 0.015, rank: -1 },
  artist: { title: 'musician', does: 'play music and sing for money', place: 'tavern', public: false, pay: 0.7, makes: 0, min: 1, share: 0.015, rank: 0 },
  student: { title: 'student', does: 'study at the school', place: 'school', public: true, pay: 0.3, makes: 0, min: 2, share: 0.04, rank: 1 },
  none: { title: 'out of work', does: 'are out of work and live on savings', place: 'home', public: false, pay: 0, makes: 0, min: 2, share: 0.05, rank: -2 },
  retired: { title: 'retired', does: 'are retired and live on a small pension', place: 'home', public: false, pay: 0, makes: 0, min: 0, share: 0, rank: 0 },
};
/** Work anyone can start without schooling. */
export const OPEN_JOBS: Job[] = ['works', 'farmer', 'builder', 'cleaner', 'driver', 'market', 'tavern'];
/** What to call what someone does. Children have no trade. */
export const titleOf = (p: { job: Job; age: number }): string => p.age >= 18 ? TRADES[p.job].title : p.job === 'student' ? 'schoolchild' : p.job !== 'none' ? `${TRADES[p.job].title}, still a child` : p.age < 6 ? 'small child' : 'child, not at school';
export const tradeOf = (job: Job): string => TRADES[job].title;
/** The group a word in a rule means, or nothing. Matches "the lowest class", "Muslims", "women". */
export const GENDERS = ['woman', 'man', 'neither a woman nor a man'] as const;
export function groupOf(word: string): string | undefined {
  const w = word.toLowerCase().trim(); if (!w) return undefined;
  if (/\bwom[ae]n\b|\bfemales?\b/.test(w)) return 'woman'; if (/\bm[ae]n\b|\bmales?\b/.test(w)) return 'man';
  if (/\bchild(ren)?\b|\bkids?\b|\bteenagers?\b/.test(w)) return 'child';
  const exact = [...FAITHS, ...PEOPLES, ...RANKS].find(k => w.includes(k.name.toLowerCase()))?.name; if (exact) return exact;
  return Object.keys(BELIEVERS).find(f => new RegExp(`\\b${BELIEVERS[f]!.slice(0, -1)}s?\\b`, 'i').test(w)) ?? (/\bislamic\b/.test(w) ? 'Islam' : /\bjewish\b/.test(w) ? 'Judaism' : /\b(no religion|no faith|atheists?)\b/.test(w) ? 'no faith' : undefined);
}
