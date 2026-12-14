/**
 * Curated, verified content. Everything here was checked against the public
 * repositories' source code; numbers always come from data/github.json.
 */
import { siDocker, siGit, siJavascript, siKubernetes, siReact, siTypescript } from 'simple-icons';
import type { GithubData } from './data';

export const IDENTITY = {
  login: 'youbinpark0408-web',
  role: 'Frontend Engineer & Builder',
  motto: 'Building the future, one commit at a time.',
  ko: '프론트엔드 개발자 · React · TypeScript · Docker · Kubernetes · RAG',
  github: 'https://github.com/youbinpark0408-web',
};

export interface ProjectInfo {
  repo: string;
  title: string;
  tagline: string;
  summary: string;
  stack: string[];
  features: string[];
}

/** Keyed by repository name. Repos without an entry still appear, using their GitHub metadata. */
export const PROJECTS: Record<string, ProjectInfo> = {
  guidepage: {
    repo: 'guidepage',
    title: 'Guidepage',
    tagline: 'Excel-driven guide review workspace',
    summary:
      'Imports a structured Excel guide sheet, renders it as a navigable table and lets reviewers attach opinions to each guide item. State persists locally in IndexedDB and can be exported back to Excel.',
    stack: ['React 18', 'Recoil', 'SheetJS (xlsx)', 'IndexedDB', 'Vite', 'GitHub Pages'],
    features: ['Excel import & export', 'Per-item opinion threads', 'Undo / redo history', 'Version history', 'Light & dark theme'],
  },
  'youbinpark0408-web': {
    repo: 'youbinpark0408-web',
    title: 'NEXUS 2077',
    tagline: 'This universe — a cinematic GitHub profile',
    summary:
      'A real-time 3D city and technology galaxy generated from public GitHub data, with cinematic README renders produced by Playwright + FFmpeg and refreshed by GitHub Actions.',
    stack: ['React', 'TypeScript', 'Three.js', 'React Three Fiber', 'GLSL', 'Playwright', 'FFmpeg', 'GitHub Actions'],
    features: ['Data-driven contribution city', 'Instanced procedural architecture', 'Seamless-loop cinematic renders', 'Daily data refresh with fallback'],
  },
};

export interface TechPlanet {
  id: string;
  label: string;
  /** Simple Icons path (CC0) or a custom glyph path in a 24×24 box. */
  iconPath: string;
  color: string;
  texture: string;
  size: number;
  orbit: number;
  /** Revolutions per GALAXY_LOOP (integer keeps renders seamless). */
  laps: number;
  phase: number;
  tilt: number;
  ring?: boolean;
  blurb: string;
}

// Custom glyphs for concepts that have no brand mark.
const GLYPH_ARCH =
  'M12 2 2 7l10 5 10-5-10-5zm-8.6 9.2L2 12l10 5 10-5-1.4-.8L12 15.5 3.4 11.2zm0 5L2 17l10 5 10-5-1.4-.8L12 20.5l-8.6-4.3z';
const GLYPH_RAG =
  'M4 3h9l5 5v5.1a5.5 5.5 0 0 0-2-.1V9h-4V5H6v14h5.3a5.5 5.5 0 0 0 1.2 2H4V3zm12.5 11a3.5 3.5 0 0 1 2.9 5.5l2.3 2.3-1.4 1.4-2.3-2.3A3.5 3.5 0 1 1 16.5 14zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z';
const GLYPH_AI =
  'M12 2a2 2 0 0 1 2 2c0 .6-.3 1.2-.7 1.5L14 8h3a3 3 0 0 1 3 3v1.3a2 2 0 1 1 0 3.4V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-1.3a2 2 0 1 1 0-3.4V11a3 3 0 0 1 3-3h3l.7-2.5A2 2 0 0 1 12 2zm-3 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z';

export const TECH: TechPlanet[] = [
  { id: 'react', label: 'React', iconPath: siReact.path, color: '#7fe3ff', texture: '2k_neptune.jpg', size: 9, orbit: 46, laps: 3, phase: 0.1, tilt: 0.05, blurb: 'Component-driven UI. Powers Guidepage and this universe.' },
  { id: 'typescript', label: 'TypeScript', iconPath: siTypescript.path, color: '#8fb4ff', texture: '2k_uranus.jpg', size: 8, orbit: 70, laps: 3, phase: 0.55, tilt: -0.08, blurb: 'Typed JavaScript. NEXUS 2077 is written in strict TypeScript.' },
  { id: 'javascript', label: 'JavaScript', iconPath: siJavascript.path, color: '#ffe7a8', texture: '2k_venus_atmosphere.jpg', size: 10, orbit: 95, laps: 2, phase: 0.3, tilt: 0.12, blurb: 'The language of the web — the majority of public code on this profile.' },
  { id: 'architecture', label: 'Frontend Architecture', iconPath: GLYPH_ARCH, color: '#b9a8ff', texture: '2k_moon.jpg', size: 11, orbit: 124, laps: 2, phase: 0.8, tilt: -0.1, ring: true, blurb: 'State design, module boundaries and build tooling for maintainable apps.' },
  { id: 'docker', label: 'Docker', iconPath: siDocker.path, color: '#6fc3ff', texture: '2k_neptune.jpg', size: 8, orbit: 150, laps: 1, phase: 0.15, tilt: 0.06, blurb: 'Containerised, reproducible environments.' },
  { id: 'git', label: 'Git', iconPath: siGit.path, color: '#ffb59a', texture: '2k_mars.jpg', size: 7, orbit: 175, laps: 1, phase: 0.62, tilt: -0.04, blurb: 'Version control and collaboration on GitHub.' },
  { id: 'kubernetes', label: 'Kubernetes', iconPath: siKubernetes.path, color: '#8fb0ff', texture: '2k_neptune.jpg', size: 9, orbit: 232, laps: 1, phase: 0.9, tilt: -0.07, blurb: 'Container orchestration — deploying and scaling services declaratively.' },
  { id: 'rag', label: 'RAG', iconPath: GLYPH_RAG, color: '#9ff0e0', texture: '2k_moon.jpg', size: 8, orbit: 258, laps: 1, phase: 0.12, tilt: 0.05, blurb: 'Retrieval-augmented generation: grounding LLM answers in your own documents.' },
  { id: 'ai', label: 'AI Engineering', iconPath: GLYPH_AI, color: '#d6b8ff', texture: '2k_jupiter.jpg', size: 13, orbit: 205, laps: 1, phase: 0.3, tilt: 0.09, ring: true, blurb: 'Building with LLMs and AI-assisted development workflows.' },
];

/** Evidence for each technology, derived from real public data only. */
export function techEvidence(id: string, d: GithubData): string {
  const own = d.repos.filter((r) => !r.fork);
  const using = (lang: string) => own.filter((r) => r.languages[lang]);
  const share = (lang: string) => d.derived.languages.find((l) => l.name === lang)?.share ?? 0;
  const names = (rs: { name: string }[]) => rs.map((r) => r.name).join(', ');
  switch (id) {
    case 'javascript': {
      const rs = using('JavaScript');
      return rs.length ? `${(share('JavaScript') * 100).toFixed(1)}% of public code · ${names(rs)}` : 'No public repository yet';
    }
    case 'typescript': {
      const rs = using('TypeScript');
      return rs.length ? `${(share('TypeScript') * 100).toFixed(1)}% of public code · ${names(rs)}` : 'Used to build this universe';
    }
    case 'react': {
      const rs = own.filter((r) => PROJECTS[r.name]?.stack.some((s) => s.startsWith('React')));
      return rs.length ? `Used in ${names(rs)}` : 'No public repository yet';
    }
    case 'git': {
      const c = own.reduce((s, r) => s + (r.commits ?? 0), 0);
      return `${c} commits across ${own.length} public ${own.length === 1 ? 'repository' : 'repositories'}`;
    }
    case 'architecture':
      return own.some((r) => r.name === 'guidepage') ? 'Recoil atoms + IndexedDB effects in Guidepage' : 'Focus area';
    default:
      return 'Focus area — no public repository yet';
  }
}

/** Architectural style per language: 0 glass curtain, 1 punched windows, 2 vertical fins. */
export function languageStyle(lang: string): { style: number; accent: number } {
  switch (lang) {
    case 'TypeScript':
      return { style: 0, accent: 0 };
    case 'JavaScript':
      return { style: 1, accent: 0.15 };
    case 'CSS':
    case 'SCSS':
      return { style: 2, accent: 1 };
    case 'HTML':
      return { style: 0, accent: 0.7 };
    case 'GLSL':
      return { style: 2, accent: 0.4 };
    default:
      return { style: 1, accent: 0.5 };
  }
}
