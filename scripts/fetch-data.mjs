#!/usr/bin/env node
/**
 * NEXUS 2077 — GitHub data collector.
 *
 * Collects only real, public data for the configured user and writes
 * data/github.json (+ a copy served by the site). Never invents numbers.
 *
 *  - With GITHUB_TOKEN / GH_TOKEN: GitHub GraphQL API (contribution calendar,
 *    totals, public repositories with languages).
 *  - Without a token: public REST API + the public contribution calendar.
 *  - On any failure or implausible response the previous good file is kept
 *    and the script exits 0, so scheduled workflows never wipe the city.
 *
 * The GraphQL query shape follows yoshi389111/github-profile-3d-contrib (MIT).
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USER = process.env.NEXUS_USER || 'youbinpark0408-web';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const OUT = [resolve(ROOT, 'data/github.json'), resolve(ROOT, 'site/public/data/github.json')];
const UA = { 'User-Agent': 'nexus-2077-profile-bot', Accept: 'application/vnd.github+json' };

const QUERY = /* GraphQL */ `
  query ($login: String!) {
    user(login: $login) {
      login
      name
      avatarUrl
      createdAt
      followers { totalCount }
      following { totalCount }
      contributionsCollection {
        totalCommitContributions
        totalIssueContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
        totalRepositoryContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
      repositories(first: 100, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) {
        totalCount
        nodes {
          name
          description
          url
          homepageUrl
          isFork
          isArchived
          stargazerCount
          forkCount
          createdAt
          pushedAt
          diskUsage
          primaryLanguage { name color }
          repositoryTopics(first: 10) { nodes { topic { name } } }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
          defaultBranchRef { target { ... on Commit { history { totalCount } } } }
        }
      }
    }
  }
`;

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function getJSON(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

async function viaGraphQL() {
  const body = await getJSON('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));
  const u = body.data.user;
  const cc = u.contributionsCollection;
  const days = cc.contributionCalendar.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({ date: d.date.slice(0, 10), count: d.contributionCount, level: LEVELS[d.contributionLevel] ?? 0 })),
  );
  const repos = u.repositories.nodes.map((r) => ({
    name: r.name,
    description: r.description,
    url: r.url,
    homepage: r.homepageUrl || null,
    fork: r.isFork,
    archived: r.isArchived,
    stars: r.stargazerCount,
    forks: r.forkCount,
    createdAt: r.createdAt,
    pushedAt: r.pushedAt,
    sizeKb: r.diskUsage,
    primaryLanguage: r.primaryLanguage?.name || null,
    topics: r.repositoryTopics.nodes.map((t) => t.topic.name),
    languages: Object.fromEntries(r.languages.edges.map((e) => [e.node.name, e.size])),
    commits: r.defaultBranchRef?.target?.history?.totalCount ?? null,
  }));
  return {
    source: 'graphql',
    profile: {
      login: u.login,
      name: u.name,
      avatarUrl: u.avatarUrl,
      createdAt: u.createdAt,
      followers: u.followers.totalCount,
      following: u.following.totalCount,
      publicRepos: u.repositories.totalCount,
    },
    totals: {
      contributions: cc.contributionCalendar.totalContributions,
      commits: cc.totalCommitContributions,
      issues: cc.totalIssueContributions,
      pullRequests: cc.totalPullRequestContributions,
      reviews: cc.totalPullRequestReviewContributions,
      repositoriesCreated: cc.totalRepositoryContributions,
      privateContributions: cc.restrictedContributionsCount,
    },
    days,
    repos,
  };
}

async function viaPublic() {
  const u = await getJSON(`https://api.github.com/users/${USER}`);
  const list = await getJSON(`https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed&type=owner`);
  const repos = [];
  for (const r of list) {
    let languages = {};
    let commits = null;
    try {
      languages = await getJSON(r.languages_url);
    } catch {}
    try {
      const res = await fetch(`https://api.github.com/repos/${USER}/${r.name}/commits?per_page=1`, { headers: UA });
      const link = res.headers.get('link') || '';
      const m = link.match(/page=(\d+)>; rel="last"/);
      commits = m ? Number(m[1]) : (await res.json()).length;
    } catch {}
    repos.push({
      name: r.name,
      description: r.description,
      url: r.html_url,
      homepage: r.homepage || (r.has_pages ? `https://${USER}.github.io/${r.name}/` : null),
      fork: r.fork,
      archived: r.archived,
      stars: r.stargazers_count,
      forks: r.forks_count,
      createdAt: r.created_at,
      pushedAt: r.pushed_at,
      sizeKb: r.size,
      primaryLanguage: r.language,
      topics: r.topics || [],
      languages,
      commits,
    });
  }
  const html = await (await fetch(`https://github.com/users/${USER}/contributions`, { headers: { 'User-Agent': UA['User-Agent'] } })).text();
  // Each day cell: data-date + id + data-level, with a sibling <tool-tip for=id>N contributions on ...</tool-tip>
  const cells = [...html.matchAll(/data-date="(\d{4}-\d{2}-\d{2})"\s+id="([^"]+)"\s+data-level="(\d)"/g)];
  const tips = new Map([...html.matchAll(/for="([^"]+)"[^>]*>(No|\d[\d,]*) contributions? on/g)].map((m) => [m[1], m[2] === 'No' ? 0 : Number(m[2].replace(/,/g, ''))]));
  const days = cells
    .map(([, date, id, level]) => ({ date, count: tips.get(id) ?? 0, level: Number(level) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 300) throw new Error(`contribution calendar parse failed (${days.length} days)`);
  return {
    source: 'public-rest',
    profile: {
      login: u.login,
      name: u.name,
      avatarUrl: u.avatar_url,
      createdAt: u.created_at,
      followers: u.followers,
      following: u.following,
      publicRepos: u.public_repos,
    },
    totals: { contributions: days.reduce((s, d) => s + d.count, 0) },
    days,
    repos,
  };
}

function derive(raw) {
  const days = raw.days;
  let longest = 0;
  let run = 0;
  let longestEnd = null;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    if (run > longest) {
      longest = run;
      longestEnd = d.date;
    }
  }
  // Current streak: count back from today (today may still be empty).
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].count > 0) current++;
    else if (i === days.length - 1) continue;
    else break;
  }
  const active = days.filter((d) => d.count > 0);
  const busiest = active.reduce((a, b) => (b.count > (a?.count ?? -1) ? b : a), null);
  const own = raw.repos.filter((r) => !r.fork);
  const langBytes = {};
  for (const r of own) for (const [k, v] of Object.entries(r.languages)) langBytes[k] = (langBytes[k] || 0) + v;
  const totalBytes = Object.values(langBytes).reduce((a, b) => a + b, 0);
  const languages = Object.entries(langBytes)
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({ name, bytes, share: totalBytes ? bytes / totalBytes : 0 }));
  const months = {};
  for (const d of days) months[d.date.slice(0, 7)] = (months[d.date.slice(0, 7)] || 0) + d.count;
  return {
    streak: { current, longest, longestEnd },
    activeDays: active.length,
    busiestDay: busiest ? { date: busiest.date, count: busiest.count } : null,
    firstDay: days[0]?.date ?? null,
    lastDay: days.at(-1)?.date ?? null,
    languages,
    months: Object.entries(months).map(([month, count]) => ({ month, count })),
    stars: own.reduce((s, r) => s + r.stars, 0),
    forks: own.reduce((s, r) => s + r.forks, 0),
  };
}

function plausible(next, prev) {
  if (!next.profile?.login || next.profile.login.toLowerCase() !== USER.toLowerCase()) return 'login mismatch';
  if (!Array.isArray(next.days) || next.days.length < 300) return 'calendar too short';
  if (prev && prev.repos?.length && next.repos.length === 0) return 'repositories vanished';
  return null;
}

async function main() {
  let prev = null;
  try {
    prev = JSON.parse(await readFile(OUT[0], 'utf8'));
  } catch {}
  let raw;
  try {
    raw = TOKEN ? await viaGraphQL() : await viaPublic();
  } catch (err) {
    if (TOKEN) {
      console.warn(`[nexus] GraphQL failed (${err.message}); trying public endpoints`);
      try {
        raw = await viaPublic();
      } catch (err2) {
        console.warn(`[nexus] public fetch failed too (${err2.message}); keeping previous data`);
        return;
      }
    } else {
      console.warn(`[nexus] fetch failed (${err.message}); keeping previous data`);
      return;
    }
  }
  const problem = plausible(raw, prev);
  if (problem) {
    console.warn(`[nexus] rejected response: ${problem}; keeping previous data`);
    return;
  }
  const data = { user: USER, generatedAt: new Date().toISOString(), ...raw, derived: derive(raw) };
  // Avoid noisy commits: only rewrite when something besides the timestamp changed.
  const strip = (d) => JSON.stringify({ ...d, generatedAt: undefined, source: undefined });
  if (prev && strip(prev) === strip(data)) {
    console.log('[nexus] data unchanged');
    return;
  }
  for (const file of OUT) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data, null, 2) + '\n');
  }
  console.log(
    `[nexus] wrote ${data.days.length} days, ${data.totals.contributions} contributions, ${data.repos.length} repos via ${data.source}`,
  );
}

main();
