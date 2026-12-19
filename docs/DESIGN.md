# Design system: Quantum Command Centre

A dark, instrument-style interface: a near-black navy canvas with a faint grid, solid dark surfaces, electric
cyan for action and focus, and restrained violet for the quantum attacker. Glass appears only on page heroes
and overlays. The printable readiness report and the downloadable quiz badge keep their own light/print
colours.

## Information architecture: one journey, six stages

`web/src/lib/siteNav.ts` is the single source of truth. Every module belongs to a stage:

| Stage | Module(s) | Next-step prompt shown on the previous page |
|---|---|---|
| 01 Discover | Threat Simulator `/simulator` | "Start by seeing which encryption a quantum computer could break" |
| 02 Understand | Harvest Now `/sndl`, How Shor Works `/shor` | "See why long-lived data needs earlier protection." |
| 03 Experiment | PQC Lab `/pqc-lab` | "Experiment with a post-quantum key exchange." |
| 04 Assess | Readiness Quiz `/quiz` | "Test your quantum-security knowledge." |
| 05 Prioritise | CBOM Dashboard `/dashboard` | "Assess a sample cryptographic inventory." |
| 06 Act | Readiness Reveal `/reveal` | "Generate your migration action plan." |

- **Sidebar (command rail):** stages in order, a "visited" tick per module, a progress bar and a reset button.
  Below 1024px it becomes a top bar plus slide-in drawer.
- **Journey bar** (`components/layout/Journey.tsx`): a compact six-stage indicator at the top of every module.
  Any stage can be opened directly; the journey is never enforced.
- **Progress** (`lib/journey.ts`): stored in `sessionStorage` for this tab only, never sent anywhere. Every read
  and write is guarded, so the site works with storage blocked.
- **Next step:** every module ends with a "Recommended next step" card using the next page's `invite` text.

## Tokens (`web/tailwind.config.ts`, prefix `qs-`)

| Token | Value | Use |
|---|---|---|
| `qs-bg` | `#050A14` | Canvas (with a 48px grid and a faint cyan glow, set in `globals.css`) |
| `qs-surface` / `qs-surface-2` | `#0A1322` / `#101C30` | Solid cards, tables, forms / raised inner cards, inputs |
| `qs-line` / `qs-line-strong` | `#1C2A42` / `#2A3B57` | Borders, gridlines / emphasised borders |
| `qs-ink` | `#E6EDF7` | Primary text |
| `qs-muted` / `qs-muted-strong` | `#8B9BB4` / `#A9B6CA` | Secondary text / secondary text on tinted fills |
| `qs-primary` / `-hover` / `-soft` | `#22D3EE` / `#67E8F9` / `#0B2533` | Electric cyan: actions, links, selection, focus |
| `qs-on-primary` | `#04121A` | Text on cyan and teal fills |
| `qs-ice` | `#7DD3FC` | Ice-blue secondary accent |
| `qs-teal` / `-ink` / `-soft` | `#2DD4BF` / `#5EEAD4` / `#0A2A2A` | "Safe / quantum-resistant / correct" |
| `qs-lavender` / `-ink` / `-soft` | `#A78BFA` / `#C4B5FD` / `#1A1638` | Quantum attacker, hypothetical values |
| `qs-sidebar` / `-2` | `#03070F` / `#0E1828` | Command rail / rail hover and active pill |
| Risk scale | rose / orange / amber / sky 300 text on 10% tints | Critical / high / medium / low only |

Fonts: Inter (body), Space Grotesk (`font-display`, headings), JetBrains Mono (instrument labels). All are
self-hosted at build time by `next/font`, so there are no runtime font requests.

### Contrast (WCAG 2.1, computed)

| Foreground | on `qs-bg` | on `surface` | on `surface-2` | on darkest tint |
|---|---|---|---|---|
| `qs-ink` | 16.81 | 15.78 | 14.48 | 12.94 |
| `qs-muted` | 7.02 | 6.59 | 6.05 | 5.40 |
| `qs-muted-strong` | 9.65 | 9.06 | 8.31 | 7.43 |
| `qs-primary` | 10.96 | 10.29 | 9.44 | 8.44 |
| `qs-teal-ink` | 13.39 | 12.57 | 11.53 | 10.31 |
| `qs-lavender-ink` | 10.73 | 10.07 | 9.24 | 8.26 |
| rose-300 / amber-300 | 10.48 / 13.74 | 9.84 / 12.90 | 9.02 / 11.83 | 8.06 / 10.57 |

`qs-on-primary` on cyan is 10.5:1 and on teal 10.2:1. Never put white text on cyan.

## Surfaces (`web/src/app/globals.css`)

| Class | Look | Use |
|---|---|---|
| `.surface` | Solid `qs-surface`, `qs-line` border, deep soft shadow | Cards, panels, tables, forms |
| `.surface-interactive` | Plus a 200ms −2px lift, a cyan-tinted border and a soft glow | Clickable cards |
| `.glass` | Dark at 72%, 14px blur, hairline highlight | Page heroes and overlays only |
| `.hud-label` | Mono, 11px, uppercase, wide tracking | Instrument labels |

- **No backdrop-filter support:** `.glass` falls back to solid `qs-surface`.
- **Panels** (`components/ui/Panel.tsx`): a header strip with a cyan status dot, the title and a mono path
  (e.g. `~/quantumshield/simulate --target`).
- **Focus:** a 2px cyan outline with a 3px offset everywhere (lighter cyan on the rail).

## Motion

- **Route transition** (`app/template.tsx`): a 350ms enter-only fade and rise, with sections staggered by
  `Reveal`. Only opacity and transform are animated, and both settle to `transform: none`.
- **Homepage network** (`components/home/QuantumNetwork.tsx`):
  - Encrypted streams flow along each connection (CSS `stroke-dashoffset`).
  - The three layers drift with the pointer (mouse only).
  - Nodes light up on hover or focus, and selection explains the node.
  - A switch shows the network re-protected with post-quantum cryptography.
- **Reduced motion:** `MotionShell` (framer-motion `reducedMotion="user"`) drops movement, and CSS stops the
  streams, the parallax, the card lift, scan, blink and ping.
- **Exception, by product decision:** the electron shells around the homepage core (`.atom-shell`,
  `.atom-nucleus`) keep their slow, steady spin under reduced motion. Nothing else is exempt.

## Honesty rules for content

- Label every number by what it rests on:
  - **Established:** public cryptanalysis.
  - **Published estimate:** hypothetical hardware.
  - **Assumption:** no published figure exists.
  - **Fact, draft plan or hypothetical:** the labels used on timelines.
- No live-data claims. The homepage reference panel holds static published figures plus a real health check of
  this site's own engine, and says so.
- Example organisations and confidentiality periods are marked **fictional** and **illustrative**.
- A CSV assessment covers only the uploaded rows, and the UI and exported plans say so.

## Rules learned from audits

- Never fade text with `opacity-*`; use `qs-muted`. On a tint, use `qs-muted-strong`.
- CSS `uppercase` changes `innerText`: tests must match case-insensitively.
- Animated elements centred with Tailwind `-translate-*` lose that centring when a CSS or framer animation
  sets `transform`. Centre them with the separate `translate` property instead.
- Grid items default to `min-width: auto`; a horizontally scrolling child needs `minmax(0, 1fr)` or
  `min-w-0` on its column.
- Run accessibility audits after entrance animations settle.

## Checks to run after UI changes

- **Accessibility:** axe-core WCAG 2.1 A/AA, on load and after interacting, plus a visible focus outline.
- **Motion:** reduced motion stops everything except the homepage shells.
- **Layout:** no horizontal scroll at 390, 768 and 1280px.
- **Navigation:** direct access, refresh, back/forward, and the drawer's focus trap.
- **Errors:** no console errors or warnings.
- **Module flows:**
  - Simulator: assumptions, compare and reset.
  - Harvest Now: presets and events.
  - Shor: quick checks.
  - PQC Lab: pipeline states.
  - Quiz: strengths/gaps.
  - CBOM: column mapping and action plan.
  - Reveal: stages and evidence.
- **Tests and build:** `npm test` (web and Python) and `npm run build`.
