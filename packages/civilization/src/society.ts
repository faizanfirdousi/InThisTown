/* The groups people belong to and the work they do. Everything here is invented: no group stands for a real one. */
import type { Place } from './mind.ts';

export interface Folk { name: string; share: number; about: string }
/** `about` is what everyone in town knows. It describes and doesn't judge. */
export const FAITHS: Folk[] = [
  { name: 'Lantern', share: 0.42, about: 'one light made the world; they light a lamp at dusk and rest on temple days' },
  { name: 'River Way', share: 0.24, about: 'every river, tree and stone has a spirit; they leave small gifts by the water' },
  { name: 'Old Names', share: 0.16, about: 'the dead still watch over their families; they speak the names of their ancestors aloud' },
  { name: 'no faith', share: 0.18, about: 'they follow no religion' },
];
export const PEOPLES: Folk[] = [
  { name: 'Haldren', share: 0.5, about: 'the largest people in the valley, whose language is used in public' },
  { name: 'Ousemi', share: 0.22, about: 'came down from the hills generations ago, with their own songs, food and accent' },
  { name: 'Tavari', share: 0.18, about: 'traders’ families from the coast, with their own language at home' },
  { name: 'Kell', share: 0.1, about: 'lived in the valley before anyone else, and are few now' },
];
/** Birth ranks are inherited. By old custom they decide who marries whom and who gets which work. No law says so. */
export const RANKS: Folk[] = [
  { name: 'High House', share: 0.12, about: 'old landowning families, used to being listened to' },
  { name: 'Guildborn', share: 0.33, about: 'families of craftsmen and clerks' },
  { name: 'Fieldborn', share: 0.37, about: 'families who worked other people’s land' },
  { name: 'Ashborn', share: 0.18, about: 'families given the dirtiest work, whom some still refuse to eat with' },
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
  editor: { title: 'newspaper editor', does: 'edit the Bellmere Post, the town’s only newspaper', place: 'hall', public: true, pay: 1.3, makes: 0, min: 1, share: 0, rank: 1, learned: true },
  judge: { title: 'judge', does: 'are the judge at the town court', place: 'court', public: true, pay: 1.9, makes: 0, min: 1, share: 0, rank: 2, learned: true },
  cleric: { title: 'cleric', does: 'lead worship at the temple', place: 'temple', public: false, pay: 1, makes: 0, min: 3, share: 0.02, rank: 0, learned: true },
  doctor: { title: 'doctor', does: 'are the doctor at the clinic', place: 'clinic', public: true, pay: 1.9, makes: 0, min: 1, share: 0.01, rank: 2, learned: true },
  nurse: { title: 'nurse', does: 'are a nurse at the clinic', place: 'clinic', public: true, pay: 1, makes: 0, min: 1, share: 0.025, rank: 0, learned: true },
  teacher: { title: 'teacher', does: 'teach at the school', place: 'school', public: true, pay: 1.2, makes: 0, min: 2, share: 0.025, rank: 1, learned: true },
  lawyer: { title: 'lawyer', does: 'are a lawyer and defend people in court', place: 'court', public: false, pay: 1.7, makes: 0, min: 1, share: 0.01, rank: 2, learned: true },
  banker: { title: 'banker', does: 'run the town’s bank from the market', place: 'market', public: false, pay: 1.9, makes: 0, min: 1, share: 0, rank: 2, learned: true },
  works: { title: 'factory worker', does: 'work at the Works, making goods', place: 'work', public: false, pay: 1, makes: 0.4, min: 3, share: 0.13, rank: -1 },
  market: { title: 'shopkeeper', does: 'run a stall at the market', place: 'market', public: false, pay: 1.2, makes: 0.8, min: 2, share: 0.075, rank: 0 },
  builder: { title: 'builder', does: 'build and repair houses', place: 'work', public: false, pay: 1.1, makes: 0, min: 1, share: 0.05, rank: -1 },
  tavern: { title: 'tavern worker', does: 'work at the tavern', place: 'tavern', public: false, pay: 0.8, makes: 0.6, min: 1, share: 0.035, rank: 0 },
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
export const tradeOf = (job: Job): string => TRADES[job].title;
/** The group a word in a rule means, or nothing. Matches "the Ashborn", "River Way followers", "women". */
export const GENDERS = ['woman', 'man', 'neither a woman nor a man'] as const;
export function groupOf(word: string): string | undefined {
  const w = word.toLowerCase().trim(); if (!w) return undefined;
  if (/\bwom[ae]n\b|\bfemales?\b/.test(w)) return 'woman'; if (/\bm[ae]n\b|\bmales?\b/.test(w)) return 'man';
  return [...FAITHS, ...PEOPLES, ...RANKS].find(k => w.includes(k.name.toLowerCase()))?.name;
}
