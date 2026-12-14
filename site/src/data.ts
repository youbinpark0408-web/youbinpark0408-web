/** Types and loader for data/github.json (produced by scripts/fetch-data.mjs). */
export interface Day {
  date: string;
  count: number;
  level: number;
}

export interface Repo {
  name: string;
  description: string | null;
  url: string;
  homepage: string | null;
  fork: boolean;
  archived: boolean;
  stars: number;
  forks: number;
  createdAt: string;
  pushedAt: string;
  sizeKb: number;
  primaryLanguage: string | null;
  topics: string[];
  languages: Record<string, number>;
  commits: number | null;
}

export interface GithubData {
  user: string;
  generatedAt: string;
  source: string;
  profile: {
    login: string;
    name: string | null;
    avatarUrl: string;
    createdAt: string;
    followers: number;
    following: number;
    publicRepos: number;
  };
  totals: { contributions: number; commits?: number; pullRequests?: number; issues?: number };
  days: Day[];
  repos: Repo[];
  derived: {
    streak: { current: number; longest: number; longestEnd: string | null };
    activeDays: number;
    busiestDay: { date: string; count: number } | null;
    firstDay: string | null;
    lastDay: string | null;
    languages: { name: string; bytes: number; share: number }[];
    months: { month: string; count: number }[];
    stars: number;
    forks: number;
  };
}

export async function loadData(): Promise<GithubData> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/github.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`data/github.json: ${res.status}`);
  return res.json();
}

export const ownRepos = (d: GithubData) => d.repos.filter((r) => !r.fork);

export function fmtDate(iso: string) {
  return new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export type Season = 'none' | 'winter' | 'newyear';

/** Seasonal mood, overridable with ?season=. Winter: Dec 15–31, New Year: Jan 1–7. */
export function currentSeason(now = new Date()): Season {
  const forced = new URLSearchParams(location.search).get('season') as Season | null;
  if (forced === 'none' || forced === 'winter' || forced === 'newyear') return forced;
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (m === 11 && d >= 15) return 'winter';
  if (m === 0 && d <= 7) return 'newyear';
  return 'none';
}
