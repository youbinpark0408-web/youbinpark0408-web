# Notices

## Third-party assets

- **Planet textures** (`site/public/textures/*`) — © [Solar System Scope](https://www.solarsystemscope.com/textures/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Colour grading is applied in shaders at runtime; the files themselves are unmodified.
- **Brand icons** — path data from [Simple Icons](https://simpleicons.org/) (CC0 1.0), used in the 3D galaxy and the README tech-stack badges (`scripts/render-badges.mjs`). All marks (React, TypeScript, JavaScript, HTML5, CSS3, Recoil, Docker, Nginx, Git, GitHub, GitLab, Figma, Claude, OpenAI, Sentry, Google Chrome, Three.js, OpenGL) are trademarks of their respective owners and are used only to identify the technologies. Concepts without an official mark (MCP, AI agents, RAG, skills, hooks, harness engineering, Playwright, React Three Fiber) use original line glyphs drawn for this project.
- **Fonts** — Space Grotesk, Inter and JetBrains Mono via [Fontsource](https://fontsource.org/), licensed under the SIL Open Font License 1.1.

## Open-source references

These projects were studied before building NEXUS 2077:

| Project | License | How it was used |
| --- | --- | --- |
| [yoshi389111/github-profile-3d-contrib](https://github.com/yoshi389111/github-profile-3d-contrib) | MIT | The GraphQL query shape (`contributionsCollection` + calendar + repository languages) in `scripts/fetch-data.mjs` follows this project. |
| [parrisdigital/repository-city](https://github.com/parrisdigital/repository-city) | MIT | Idea reference: repositories as city districts. No code copied. |
| [ryanpolasky/ryme.md](https://github.com/ryanpolasky/ryme.md) | MIT | Idea reference: rendering animated README banners in a real browser. No code copied. |
| [srizzon/git-city](https://github.com/srizzon/git-city) | AGPL-3.0 | Visual/technical reference only. No code used, so no AGPL obligations apply. |
| [igun997/commits-city](https://github.com/igun997/commits-city) | No license (all rights reserved) | Visual reference only. No code used. |

### yoshi389111/github-profile-3d-contrib — MIT License

```
MIT License

(c) 2021 SATO, Yoshiyuki

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
