import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import './styles.css';
import { StrictMode, Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IDENTITY, PROJECTS } from './content';
import { fmtDate, loadData, ownRepos, type GithubData } from './data';

const Explorer = lazy(() => import('./Explorer').then((m) => ({ default: m.Explorer })));
const RenderStage = lazy(() => import('./RenderStage').then((m) => ({ default: m.RenderStage })));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Static fallback for browsers without WebGL (and for no-JS crawlers via the README). */
function Fallback({ data }: { data: GithubData | null }) {
  const base = import.meta.env.BASE_URL;
  return (
    <main className="fallback">
      <img src={`${base}media/banner-poster.jpg`} alt="NEXUS 2077 — a futuristic city under a ringed planet" />
      <section>
        <div className="eyebrow">NEXUS 2077 · STATIC MODE</div>
        <h1>{IDENTITY.login}</h1>
        <p>
          {IDENTITY.role} — {IDENTITY.motto}
        </p>
        <p lang="ko">{IDENTITY.ko}</p>
        <p className="muted">Your browser has WebGL disabled, so the interactive 3D universe is replaced by this summary.</p>
        {data && (
          <>
            <img className="card" src={`${base}media/telemetry-dark.svg`} alt="Developer telemetry" />
            <ul className="projects">
              {ownRepos(data).map((r) => (
                <li key={r.name}>
                  <a href={r.url}>{PROJECTS[r.name]?.title ?? r.name}</a> — {PROJECTS[r.name]?.tagline ?? r.description ?? ''}{' '}
                  <span className="muted">(updated {fmtDate(r.pushedAt.slice(0, 10))})</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <a className="cta" href={IDENTITY.github}>
          github.com/{IDENTITY.login} ↗
        </a>
      </section>
    </main>
  );
}

function App() {
  const [data, setData] = useState<GithubData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const params = new URLSearchParams(location.search);
  const render = params.get('render');
  const webgl = hasWebGL() && params.get('static') === null;
  useEffect(() => {
    loadData().then(setData, (e) => setError(String(e)));
  }, []);
  if (!webgl) return <Fallback data={data} />;
  if (error) return <Fallback data={null} />;
  if (!data) return <div className="boot" aria-busy="true" />;
  return <Suspense fallback={<div className="boot" aria-busy="true" />}>{render ? <RenderStage mode={render} data={data} /> : <Explorer data={data} />}</Suspense>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
