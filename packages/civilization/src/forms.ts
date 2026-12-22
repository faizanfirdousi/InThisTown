/* How the town is governed. Each choice changes who really decides, and is announced, spread and taken back like
   any rule. None of them is given a built-in reward or penalty: whether people work harder, trust more or resist
   under one or another is left to the people. */

export interface Option { id: string; name: string; about: string }
export const INSTITUTIONS = {
  rule: { title: 'Who makes the rules', options: [
    { id: 'ruler', name: 'You alone', about: 'Whatever you announce counts at once.' },
    { id: 'council', name: 'A council you appoint', about: 'Three people vote on each of your rules and can block it. You choose them and can dismiss them. You can also ignore their no, but everyone hears of it.' },
    { id: 'elected', name: 'An elected council', about: 'Everyone votes, every ten days, for three people who can block your rules. You can’t dismiss them. You can ignore their no, but everyone hears of it.' }] },
  court: { title: 'Who controls the court', options: [
    { id: 'independent', name: 'A free judge', about: 'The judge decides every arrest. You can’t dismiss the judge.' },
    { id: 'ruler', name: 'You do', about: 'There are no trials. You decide who stays in jail, and who the judge is.' }] },
  press: { title: 'Who controls the news', options: [
    { id: 'free', name: 'A free press', about: 'Two newspapers print what their editors like. You can’t dismiss an editor.' },
    { id: 'controlled', name: 'You do', about: 'Only the Town News may appear, and it may not say bad things about you. You choose its editor.' }] },
  owners: { title: 'Who owns shops, farms and the factory', options: [
    { id: 'private', name: 'Private owners', about: 'Each job pays differently. Owners pay rent to the town.' },
    { id: 'state', name: 'The town', about: 'Everyone earns the same. The town pays all wages and keeps all income.' },
    { id: 'shared', name: 'The people who work there', about: 'What is left over is shared out among the workers. The town gets less rent.' }] },
  school: { title: 'School', options: [
    { id: 'free', name: 'Free', about: 'The town pays teachers and gives students a little money.' },
    { id: 'paid', name: 'Paid', about: 'Students pay 2 coins a day, or have to leave.' },
    { id: 'compulsory', name: 'Free, and everyone under 24 must go', about: 'They have to leave their job for it.' }] },
  faith: { title: 'Official religion', options: [
    { id: 'none', name: 'No official religion', about: 'People of any religion can have any town job.' },
    ...['Christianity', 'Islam', 'Hinduism', 'Buddhism', 'Judaism', 'Sikhism'].map(f => ({ id: f, name: f, about: 'Only its followers may be officials, judges, police or teachers.' }))] },
  support: { title: 'Money from the town', options: [
    { id: 'work', name: 'For people without work', about: 'The daily support goes to whoever has no work.' },
    { id: 'all', name: 'For everyone', about: 'Everyone gets the daily support, rich or poor.' },
    { id: 'none', name: 'For nobody', about: 'People without work live on what they have.' }] },
} satisfies Record<string, { title: string; options: Option[] }>;
export type Institution = keyof typeof INSTITUTIONS;
export type Form = Record<Institution, string>;
export const FORM: Form = { rule: 'ruler', court: 'independent', press: 'free', owners: 'private', school: 'free', faith: 'none', support: 'work' };
const SAY: Record<Institution, Record<string, string>> = {
  rule: { ruler: 'The ruler decides alone', council: 'A council chosen by the ruler votes on every rule', elected: 'A council elected by the people votes on every rule' },
  court: { independent: 'A free judge decides about arrests', ruler: 'The ruler decides about arrests, without trials' },
  press: { free: 'The newspapers are free', controlled: 'The ruler controls the news' },
  owners: { private: 'Shops, farms and the factory have private owners', state: 'The town owns all shops, farms and the factory, and everyone earns the same', shared: 'Shops, farms and the factory belong to the people who work there' },
  school: { free: 'School is free', paid: 'Students pay 2 coins a day for school', compulsory: 'Everyone under 24 must go to school' },
  faith: { none: 'No religion is official', ...Object.fromEntries(['Christianity', 'Islam', 'Hinduism', 'Buddhism', 'Judaism', 'Sikhism'].map(f => [f, `${f} is the official religion, and only its followers may be officials, judges, police or teachers`])) },
  support: { work: 'People without work get daily support', all: 'Everyone gets daily support', none: 'Nobody gets daily support' },
};
export const formWords = (f: Partial<Form>): string[] => (Object.keys(INSTITUTIONS) as Institution[]).flatMap(k => { const v = f[k], s = v && SAY[k][v]; return s ? [s] : []; });

export const OFFICES = ['judge', 'official', 'editor', 'council'] as const;
export type Office = typeof OFFICES[number];
/** What the ruler can do besides making rules. */
export type Ruling = { type: 'appoint'; office: Office; id: number; /** Whom they replace, if anyone. */ out: number } | { type: 'jail'; id: number; days: number } | { type: 'overrule'; law: string };
export const SEATS = 3, TERM = 10;
