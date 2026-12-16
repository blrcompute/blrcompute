# blrcompute

Website for **[blrcompute](https://blrcompute.in)** — an independent computing collective founded in Bengaluru and open to the world.

Built with [Astro](https://astro.build/) (static output), TypeScript, vanilla CSS, KaTeX, Shiki syntax highlighting, and self-hosted typography (`Source Serif 4`, `Libre Baskerville`, `IBM Plex Mono`, and KaTeX fonts; see [`public/fonts/LICENSES.txt`](public/fonts/LICENSES.txt)). Ships static HTML/CSS with zero client-side JavaScript.

---

## Local development

Requires **Node.js 22 LTS** (pinned in [`.nvmrc`](.nvmrc), `>= 22.19.0 < 23`) and npm.

```sh
npm ci
npm run dev
```

Available scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local Astro development server (`http://localhost:4321`) |
| `npm run check` | Type-check TypeScript, Astro components, and content schemas (`astro check`) |
| `npm run build` | Run `astro check` followed by `astro build` into `dist/` |
| `npm run preview` | Preview the production `dist/` bundle with Astro |
| `npm run preview:cf` | Preview `dist/` locally through Cloudflare Workers Static Assets (`wrangler dev`) |
| `npm run deploy` | Deploy `dist/` manually via Wrangler (`wrangler deploy`) |

---

## Publishing content

Content is managed via Astro Content Collections with Zod schema validation in [`src/content.config.ts`](src/content.config.ts).

### Publishing an article

Add a Markdown file under `src/content/articles/<slug>.md`:

```markdown
---
title: "Understanding Memory Bandwidth on Local Accelerators"
description: "An experimental measurement of roof-line ceilings across unified-memory architectures."
author: "Ada Lovelace"
pubDate: 2027-01-14
subject: "Systems & HPC"
# Optional fields:
# displayDate: "January 2027"
# updatedDate: 2027-01-20
# readingTime: "8 min read"   # Computed automatically if omitted
# draft: true                 # Excluded from production builds and RSS
---

Body prose in Markdown. Supports inline math ($E = mc^2$), display equations:

$$
\frac{dx}{dt} = \sigma(y - x)
$$

Fenced syntax-highlighted code blocks, HTML `<figure>`/`<figcaption>` blocks with inline SVGs, Markdown tables, and footnotes[^1].

[^1]: Footnotes render cleanly at the end of the article.
```

- Published articles appear automatically in **02 — Articles** on the homepage, at `/articles/<slug>`, in `/rss.xml`, and in `/sitemap-index.xml`.
- The founding manifesto lives at [`src/content/articles/manifesto.md`](src/content/articles/manifesto.md) with `permalink: "/manifesto"` so its canonical URL remains `/manifesto`.

### Announcing a gathering

Add a Markdown file under `src/content/gatherings/<slug>.md`:

```markdown
---
title: "Reading Group: Raft & Practical Consensus"
date: 2027-01-25
time: "18:30"
timezone: "IST"
speaker: "Speaker Name"       # Optional
host: "Host Name"             # Optional
description: "Walkthrough of leader election invariants, log compaction, and failure-injection experiments."
location: "Bengaluru (Indiranagar)"
format: "in-person"           # "in-person" | "virtual" | "hybrid" (optional)
registrationUrl: "https://example.org/rsvp"   # Optional
# Post-event artifact links (optional):
# recordingUrl: "https://example.org/video"
# slidesUrl: "https://example.org/slides"
# codeUrl: "https://github.com/blrcompute/..."
# draft: true
---
```

- Gatherings dated today or later appear under **Upcoming**; earlier gatherings move automatically to **Past** on rebuild.
- When no gatherings are published, **Meetups & Talks** displays *First gathering to be announced.*

### Mathematical figures

Programmatic SVG figures live in [`src/lib/figures/`](src/lib/figures/) (Poincaré disk `{7, 3}` hyperbolic tessellation, fourth-order Hilbert curve, analytical iso-contour field, 3D numerical wireframe surface, and logistic-map bifurcation diagram) and render statically at build time via [`src/components/MathematicalFigure.astro`](src/components/MathematicalFigure.astro) with zero client-side JavaScript.

---

## Continuous integration (GitHub Actions)

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request targeting `main`:

- Uses least-privilege `contents: read` permissions and cancels superseded runs.
- Pins Node.js via `.nvmrc` and installs dependencies deterministically with `npm ci`.
- Runs `npm run build` (`astro check && astro build`), validating TypeScript, Astro components, and content schemas before producing the static site.
- Holds **no** Cloudflare API tokens or deployment secrets.

### Recommended GitHub branch protection for `main`

In **Settings → Branches** (or **Rules → Rulesets**):

1. Protect the `main` branch.
2. Require a pull request before merging.
3. Require status checks to pass before merging — select **`Type-check and build`** (from `.github/workflows/ci.yml`) and enable **Require branches to be up to date before merging**.
4. Block force pushes and branch deletions.

---

## Production hosting (Cloudflare Workers Builds)

Static assets are configured in [`wrangler.jsonc`](wrangler.jsonc) (`assets.directory = "./dist"`, `html_handling = "auto-trailing-slash"`, `not_found_handling = "404-page"`).

### Connecting the GitHub repository to Cloudflare Workers Builds

1. In the Cloudflare dashboard, open **Workers & Pages → Create → Workers → Import a repository** and select `blrcompute/blrcompute`.
2. Configure the build settings:
   - **Production branch:** `main`
   - **Preview deployments:** Enable automatic preview builds for non-production branches and pull requests
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/` (repository root)
   - **Node.js version:** `22` (automatically detected from `.nvmrc`; optionally set `NODE_VERSION=22`)
3. Verify the generated `*.workers.dev` preview/production deployment first.
4. Once verified, attach the custom domain `blrcompute.in` under **Worker → Settings → Domains & Routes**.

### Preserving GitHub Pages during migration

The existing founding manifesto deployment at `https://blrcompute.github.io` (in the sibling `blrcompute.github.io` repository) remains untouched so it stays live until `https://blrcompute.in` on Cloudflare Workers Static Assets has been verified.
