import { ORDINARY, REGIMES, SINGLE_CHANGES } from '@inthistown/engine';
import type { Assumptions, Metric, Policy } from '@inthistown/engine';

type Show = (v: never) => string;
export interface Control { key: keyof Policy; name: string; help?: string; show?: Show; options?: Record<string, string> }
const crowns = (n: number) => n ? n + ' cr a day' : 'None';

export const CONTROLS: { title: string; list: Control[] }[] = [
  { title: 'Who rules', list: [
    { key: 'rulers', name: 'How rulers are chosen', options: { elected: 'Elected yearly', lottery: 'Drawn by lot', appointed: 'Appointed' }, help: 'Appointed rulers are picked for loyalty and can’t be voted out' },
    { key: 'courts', name: 'Independent courts and audits' },
    { key: 'press', name: 'Free press', help: 'Without it, some people tell pollsters what you want to hear' },
  ] },
  { title: 'Who owns, who gets', list: [
    { key: 'owners', name: 'Who owns the firms', options: { private: 'Private', coop: 'Their workers', state: 'The state' }, help: 'Owners get the profit. The state also covers its firms’ losses' },
    { key: 'pay', name: 'Pay', options: { skill: 'By skill', equal: 'Equal' } },
    { key: 'fixedPrices', name: 'Freeze prices', help: 'Prices stop responding to what is scarce' },
    { key: 'freeFood', name: 'Free food for everyone', help: 'The treasury pays the market while it can' },
    { key: 'surplus', name: 'When the treasury has plenty', options: { works: 'Public works', dividend: 'Share it out', hoard: 'Keep it' } },
  ] },
  { title: 'Work and time', list: [
    { key: 'days', name: 'Working days a week', help: 'At 7, nobody has a weekend' },
    { key: 'hours', name: 'Hours in a working day', show: (v: number) => v + ' h' },
    { key: 'ritual', name: 'Mandatory rituals', show: (v: number) => v ? v + ' h a week' : 'None', help: 'Takes free time and some work time. Skipping it can mean a fine' },
  ] },
  { title: 'Money', list: [
    { key: 'tax', name: 'Income tax', show: (v: number) => v + '%', help: 'Pays for police, pensions, benefits and the clinic' },
    { key: 'minWage', name: 'Minimum daily wage', show: (v: number) => v + ' cr' },
    { key: 'ubi', name: 'Basic income for everyone', show: crowns },
    { key: 'print', name: 'Print money and hand it out', show: crowns },
    { key: 'clinic', name: 'Clinic budget', show: crowns },
  ] },
  { title: 'Order', list: [
    { key: 'police', name: 'Police officers' },
    { key: 'jail', name: 'Jail for theft', show: (v: number) => v ? v + ' days' : 'None', help: 'Worse crimes are multiples of this' },
    { key: 'crackdown', name: 'Arrest protesters' },
    { key: 'borders', name: 'Forbid people to leave' },
  ] },
];

export interface Preset { id: string; name: string; what: string; set: Partial<Policy> }
export const GOVERNMENTS: Preset[] = [
  { id: 'ordinary', name: 'Ordinary democracy', what: 'Yearly elections, private firms, courts and a free press', set: {} },
  { id: 'lottery', name: 'Rule by lottery', what: 'The council is drawn at random each year', set: REGIMES.lottery },
  { id: 'socialdem', name: 'Social democracy', what: 'Private firms, high tax, basic income, a large clinic', set: REGIMES.socialdem },
  { id: 'coops', name: 'Market socialism', what: 'Workers own the firms, markets stay', set: REGIMES.coops },
  { id: 'commune', name: 'Egalitarian commune', what: 'Shared firms, equal pay, free food, still elected', set: REGIMES.commune },
  { id: 'demplanned', name: 'Democratic planning', what: 'State firms and frozen prices, with elections', set: REGIMES.demplanned },
  { id: 'planned', name: 'One-party planning', what: 'State firms and frozen prices, no one to answer to', set: REGIMES.planned },
  { id: 'dictator', name: 'Dictatorship', what: 'Private firms, no checks, no protest, no leaving', set: REGIMES.dictator },
];
export const STRANGE: Preset[] = [
  { id: 'noweekend', name: 'No weekends', what: 'Everyone works seven days', set: SINGLE_CHANGES.noweekend },
  { id: 'threeday', name: 'Three-day week', what: 'Four days off', set: SINGLE_CHANGES.threeday },
  { id: 'rituals', name: 'Forced daily rituals', what: 'An hour a day, with fines', set: SINGLE_CHANGES.rituals },
  { id: 'unaccountable', name: 'No accountability', what: 'No elections, courts or free press', set: SINGLE_CHANGES.unaccountable },
  { id: 'nopolice', name: 'No police', what: 'Nobody enforces the law', set: SINGLE_CHANGES.nopolice },
  { id: 'ubi', name: 'Basic income', what: '3 crowns a day each, 40% tax', set: SINGLE_CHANGES.ubi },
  { id: 'equalpay', name: 'Equal pay', what: 'Every job pays the same', set: SINGLE_CHANGES.equalpay },
  { id: 'printing', name: 'Print money', what: '600 crowns a day, handed out', set: SINGLE_CHANGES.printing },
];
export const PRESETS = [...GOVERNMENTS, ...STRANGE];
export const full = (set: Partial<Policy>): Policy => ({ ...ORDINARY, ...set });

export interface MetricLabel { name: string; digits: number; unit: string; help?: string }
export const METRIC_LABELS: Record<Metric, MetricLabel> = {
  gdp: { name: 'Output per day', digits: 0, unit: ' cr', help: 'Everything sold in town, at fixed prices' },
  perHour: { name: 'Output per hour worked', digits: 2, unit: ' cr' }, perHead: { name: 'Output per person', digits: 1, unit: ' cr' },
  well: { name: 'Wellbeing', digits: 0, unit: '/100', help: 'Low stress, rest, belonging, health and enough money' },
  crime: { name: 'Crimes a week per 1,000', digits: 1, unit: '' }, tired: { name: 'Tiredness', digits: 0, unit: '/100' },
  belong: { name: 'Sense of belonging', digits: 0, unit: '/100' }, health: { name: 'Health', digits: 0, unit: '/100' },
  approve: { name: 'Real approval', digits: 0, unit: '%', help: 'What people privately think. No real ruler can see this' }, says: { name: 'Approval in the polls', digits: 0, unit: '%' },
  gini: { name: 'Wealth inequality', digits: 0, unit: '/100', help: '0: everyone has the same. 100: one person has everything' }, poor: { name: 'People in poverty', digits: 1, unit: '%' },
  unemp: { name: 'Unemployment', digits: 1, unit: '%' }, price: { name: 'Price level', digits: 1, unit: ' cr' }, pop: { name: 'Population', digits: 0, unit: '' },
  treasury: { name: 'Treasury', digits: 0, unit: ' cr' }, stolen: { name: 'Stolen by officials so far', digits: 0, unit: ' cr' },
  shortage: { name: 'Shortages', digits: 1, unit: '%', help: 'Goods people could afford but couldn’t find' },
};

export const ASSUMPTIONS: Record<keyof Assumptions, { name: string; help: string }> = {
  fatigue: { name: 'How much tiredness hurts', help: 'Lower output and health when people are exhausted' },
  bonding: { name: 'How much rituals bond people', help: 'Belonging gained from doing things together' },
  deterrence: { name: 'How much punishment scares people', help: 'Weight people give to being caught' },
  resent: { name: 'How much force is resented', help: 'Anger from being compelled' },
  voice: { name: 'How much having a say matters', help: 'At zero, a competent autocrat is as legitimate as a parliament' },
  incentive: { name: 'How much effort follows reward', help: 'At zero, people work just as hard for equal pay' },
  fairness: { name: 'How much unfairness angers people', help: 'Some want equal shares, others want pay to match contribution' },
};

export const fmt = (x: number, digits = 0): string => (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toLocaleString('en', { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const value = (m: Metric, x: number): string => fmt(x, METRIC_LABELS[m].digits) + METRIC_LABELS[m].unit;
export const signed = (x: number, digits = 0): string => (Math.abs(x) < 0.5 * 10 ** -digits ? '' : x > 0 ? '+' : '−') + fmt(Math.abs(x), digits);
export const date = (day: number): string => 'Year ' + (Math.floor(day / 360) + 1) + ', day ' + (day % 360 + 1);
