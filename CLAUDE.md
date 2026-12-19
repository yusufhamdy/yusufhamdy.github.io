# Portfolio — Yusuf Hamdy

Owner: Yusuf Hamdy.
Positioning: «بعمل المنتج، وبعمل المحتوى اللي بيشد الناس ليه.» / "I make the product — and the content that pulls people to it."

## Token and agent economy (binding for the whole project)
- No subagents unless a step truly needs parallel work. Then at most 1, haiku for search/reading, stopped at 60k tokens.
- Read only the lines needed. Never print whole files, big JSON or long logs. Reports are short: paths and results.
- One pass per step. Do not repeat the same check.
- Any step over 20 min: say why before starting.

## Stack
Astro + React integration, TypeScript, plain CSS with CSS variables (`src/styles/tokens.css`). No Tailwind unless a later step needs it.
Routes: `/ar` (RTL, default) and `/en` (LTR). The language switch keeps the same page. Lab pages live at `/{ar,en}/lab/*` and are not linked in the nav.

## Content and honesty
- All changeable content lives in `data/site.json`, bilingual (ar/en), edited through Pages CMS (`.pages.yml`).
- Every number comes from `data/site.json` with its `asOf` date. Never invent numbers, clients or testimonials.
- Every section has an `achievements` list; adding one renders automatically in both languages, no code change.

## Visual rules
- No AI-generated images, logos, icons or banners. No stock gradients or glows beyond the approved background and cursor halo.
- Real screenshots and real frames only.
- Background is #070707 with fine film grain. Color lives only in the soft color-field shader (muted violet, magenta, coral, cool beige core) behind the hero, fading to near-black below it, plus the cursor halo.
- Layout: no boxed cards or panel backgrounds. Each section starts with a thin full-width line, title on the start side, number like "(02)" on the end side.

## Skills
- ui-ux-pro-max and design-system for accessibility, responsive, performance and tokens. brand for a short identity guide later.
- Fonts come from the ui-ux-pro-max typography data, never from defaults. Self-hosted only.
- Never run the design skill's logo/icon/CIP generation scripts.
- 21st components only for interaction patterns, always fully restyled to our tokens.

## Accessibility
Text contrast at least 4.5:1, visible keyboard focus, alt text, `prefers-reduced-motion` respected everywhere.

## Performance
Mobile-first, lazy media, no layout shift. The shader never blocks the main thread (half resolution, paused when hidden, lighter on low-end devices).

## Arabic
Tone: realistic, natural Egyptian colloquial. No formal Arabic, no marketing language.
Digits: Western digits (0-9) everywhere, Arabic pages included («تحدّي 20 يوم», «اليوم 4»).
Fonts: IBM Plex Sans (Latin) + IBM Plex Sans Arabic, self-hosted in `public/fonts`, weights 400/500/700 only.
RTL with logical CSS properties only (inline-start/end, margin-inline, etc.). Fonts must cover Arabic and Latin.

## Git
Local only until Yusuf approves creating a GitHub repo. `_refs/` (read-only clones of his GitHub projects) is gitignored and never modified.

## Launch checklist
- Until the custom domain is connected, every page has <meta name="robots" content="noindex"> (src/layouts/Base.astro) and public/robots.txt disallows all. Remove both at launch.
- /lab pages are dev-only: they are excluded from the production build.
