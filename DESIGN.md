---
name: LockIn
description: Private 2-user university discovery, application tracker, and relocation hub
colors:
  terracotta: "#D47E52"
  terracotta-hover: "#E08B60"
  slate-blue: "#7C90B8"
  emerald: "#34D399"
  amber: "#F59E0B"
  coral: "#F87171"
  canvas: "#111113"
  surface-sunken: "#141417"
  surface: "#18181B"
  surface-elevated: "#232327"
  hairline: "rgba(255, 255, 255, 0.06)"
  border-strong: "rgba(255, 255, 255, 0.12)"
  text-primary: "#F5F2EB"
  text-secondary: "#A3A3A8"
  text-muted: "#7A7A82"
typography:
  display:
    fontFamily: "Newsreader, Georgia, 'Times New Roman', serif"
    fontSize: "2rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Newsreader, Georgia, 'Times New Roman', serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
  mono:
    fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.canvas}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.terracotta-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "10px 16px"
  chip-filter:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  chip-filter-active:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.canvas}"
  card-playlist:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input-field:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
---

# Design System: LockIn

## Overview

**Creative North Star: "The Velvet Liner Notes"**

LockIn is a high-craft, Operate-mode collaborative workspace built exclusively for Shabih and Shifa to research universities, coordinate city relocations, and manage independent degree applications across desktop and phone. Instead of cold SaaS admin dashboards (`zinc-950` boxes, `indigo-500` buttons, four-card KPI strips), LockIn borrows the tactile rhythm of a Spotify playlist paired with Netflix's scannable horizontal shelves: velvet-charcoal surfaces, real campus and city cover photography, warm parchment typography, and crisp tracklist rows where two partners' independent paths sit side by side.

Every visual choice earns its keep in daily task execution. Photography provides instant geographic and institutional recognition without slowing search; progressive disclosure keeps mobile screens calm at 375px–430px while preserving 100% inline checklist, currency, and provenance granularity one tap away. Generic SaaS stat-card grids, uppercase eyebrow kickers above headings, and one-sided accent border stripes are explicitly rejected.

**Key Characteristics:**
- Velvet-charcoal tonal layering (`#111113` canvas, `#141417` sunken rail/inputs, `#18181B` cards, `#232327` interactive hover) separated by whisper-quiet `rgba(255, 255, 255, 0.06)` hairlines.
- Dual-partner identity color coding drawn directly from the interlocking LockIn mark: Warm Terracotta (`#D47E52`) for primary actions and Partner Slot 1, paired with Cool Slate Blue (`#7C90B8`) for companion accents and Partner Slot 2.
- Editorial serif (`Newsreader`) reserved strictly for the brand wordmark, page heroes, and City Plan playlist titles, paired with geometric UI sans (`Plus Jakarta Sans`) and strict `tabular-nums` alignment on all dates, counts, GPAs, and FX figures.
- Spotify-inspired City Plan playlist headers + university tracklists alongside Netflix-style `snap-x` horizontal media shelves.
- First-class phone ergonomics: sticky 5-tab bottom bar (`≥44px` tap targets), horizontal swipe filter pills, and slide-up mobile bottom sheets instead of cramped modals.

## Colors

Warm ceramic terracotta and muted slate blue anchor an intimate, low-glare dark room designed for evening planning sessions on laptops and phones alike.

### Primary
- **Kiln Terracotta** (`#D47E52`, hover `#E08B60`): Signature brand accent from the left link of the LockIn mark. Powers primary pill CTAs, active navigation icons, focus rings, text selection washes, and Partner Slot 1 identity badges.

### Secondary
- **Harbor Slate Blue** (`#7C90B8`): Companion brand accent from the right link of the LockIn mark. Carries Partner Slot 2 identity badges, secondary data bars (search quota), and submitted/informational status pills.

### Tertiary
- **Verified Emerald** (`#34D399`): Reserved strictly for verified field locks, validated URLs, completed checklist progress, and `Offer Received` milestones.
- **Deadline Amber** (`#F59E0B`): Signals approaching deadlines (`≤30 days`), `In Progress` / `Waitlisted` states, and stale-cache warnings.
- **Urgent Coral** (`#F87171`): Signals overdue or critical (`≤7 days`) deadlines, `Rejected` outcomes, and destructive actions.

### Neutral
- **Velvet Charcoal** (`#111113`): Primary app canvas and dark ink on terracotta primary pills.
- **Sunken Obsidian** (`#141417`): Desktop left navigation rail, form input wells, and nested checklist/note drawers.
- **Elevated Vinyl** (`#18181B`): Primary surface for playlist cards, track containers, shelf cards, and sheets.
- **Interactive Slate** (`#232327`): Hover state on tracklist rows, selected segmented controls, and secondary action pills.
- **Warm Parchment** (`#F5F2EB`): Primary foreground text and numerals (~16.8:1 contrast on canvas).
- **Muted Pewter** (`#A3A3A8`): Secondary metadata, locations, and descriptions (~7.1:1 contrast on canvas).
- **Quiet Ash** (`#7A7A82`): Tertiary captions, FX attribution timestamps, and `"Not found — add manually"` placeholders (~4.55:1 contrast on canvas).
- **Whisper Hairline** (`rgba(255, 255, 255, 0.06)`): Structural row dividers and subtle card outlines.

### Named Rules
**The Dark-Ink-On-Terracotta Rule.** Solid Kiln Terracotta (`#D47E52`) buttons and active filter pills always set labels in Velvet Charcoal (`#111113`, 6.21:1 contrast) rather than white (`3.04:1`), delivering crisp legibility and tactile warmth.

**The Partner-Pair Rule.** Whenever both partners' tracks or assessments appear together, Slot 1 carries a Terracotta (`#D47E52`) tint and Slot 2 carries a Slate Blue (`#7C90B8`) tint so ownership reads at a glance without repeating verbose headers.

**The Semantic Restraint Rule.** Emerald, Amber, and Coral appear only when encoding real state (verification, offer, deadline urgency, or error)—never as decorative card themes.

## Typography

**Display Font:** Newsreader (with Georgia, Times New Roman serif fallback)
**Body Font:** Plus Jakarta Sans (with system-ui sans-serif fallback)
**Label/Mono Font:** Geist Mono (for external portal reference IDs and technical identifiers only)

**Character:** Literary warmth at the threshold, precision instrument inside the task. `Newsreader` links the interface directly to the serif LockIn wordmark, while `Plus Jakarta Sans` handles dense status pills, checklists, and multi-currency comparisons without visual friction.

### Hierarchy
- **Display** (`500`, `2rem` / `32px`, line-height `1.15`, tracking `-0.02em`): Top-level workspace titles (`My Applications`, `Shared City Plans`) and splash wordmark.
- **Headline** (`500`, `1.5rem` / `24px`, line-height `1.2`, tracking `-0.015em`): City Plan playlist hero titles and university detail headers.
- **Title** (`600`, `1rem` / `16px`, line-height `1.35`, tracking `-0.01em`): University names in tracklist rows, shelf card titles, and sheet headers.
- **Body** (`400`, `0.875rem` / `14px` desktop, `1rem` / `16px` inside mobile inputs, line-height `1.55`, max measure `68ch`): Notes, descriptions, and form controls.
- **Label** (`500–600`, `0.75rem` / `12px`, line-height `1.35`): Pill buttons, status badges, filter chips, and metadata captions.

### Named Rules
**The Serif Boundary Rule.** `Newsreader` is restricted to the LockIn wordmark, page `<h1>` titles, City Plan playlist `<h2>` titles, and `<CoverArt>` monograms; never set buttons, badges, inputs, or table cells in serif.

**The Tabular Discipline Rule.** Every deadline countdown, date, checklist fraction, GPA, quota counter, and `<FxAmount>` currency figure must apply `font-variant-numeric: tabular-nums` so stacked tracklist columns align cleanly.

**The No-Eyebrow Rule.** Never stack tracked-out uppercase kicker or eyebrow labels above a heading; let the heading and inline status pills carry hierarchy directly.

## Layout

LockIn uses a fixed structural shell built for equal desktop and mobile depth:
- **Desktop (`≥768px`):** Fixed `240px` sunken left sidebar (`#141417`) dedicated to workspace navigation, live Supabase Realtime status, and compact AI quota meters, paired with a `64px` sticky blurred top header (`#111113/88`) housing context breadcrumbs on the left and `<LockInLogo variant="horizontal" />` prominently on the top-right. Main content centers within `max-w-6xl` (`1152px`) with `32px` horizontal padding and `24px–32px` vertical section rhythm.
- **Mobile (`375px–767px`):** Sticky `56px` 3-column top bar with user avatar + live sync dot on the left, `<LockInLogo variant="horizontal" />` centered, and sign-out on the right, paired with a sticky 5-tab Spotify-style bottom navigation bar (`min-h-[56px]` plus `env(safe-area-inset-bottom)`).
- **Horizontal Media Shelves:** Urgent deadlines and pinned City Plans sit in `overflow-x-auto snap-x snap-mandatory` shelves (`248px–288px` card width, `14px` gap) for rapid thumb scanning above the main list.
- **Progressive Disclosure:** Tracklist rows keep primary signals (thumbnail, university, degree, dual partner statuses, deadline, cost, primary edit CTA) visible on a single clean row and tuck checklists, shared notes, and owner-only private notes inside an inline expandable workspace drawer.

## Elevation & Depth

LockIn relies primarily on **velvet tonal steps** (`#111113` canvas → `#141417` sunken wells → `#18181B` cards → `#232327` hover/selected controls) bounded by `1px solid rgba(255, 255, 255, 0.06)` hairlines. At rest, tracklist cards sit flat without drop shadows. Shadows are reserved strictly for physical focal objects (playlist cover art tiles) and floating overlays (drawers and bottom sheets).

### Shadow Vocabulary
- **Cover Art Lift** (`box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45)`): Anchors square `<CoverArt>` city tiles inside playlist headers.
- **Sheet & Drawer Float** (`box-shadow: 0 -16px 48px rgba(0, 0, 0, 0.65)` mobile / `-16px 0 48px rgba(0, 0, 0, 0.6)` desktop): Separates slide-up bottom sheets and side drawers from the dimmed backdrop.

### Named Rules
**The Single-Elevation-Cue Rule.** Declare elevation once: resting cards use tonal fill + hairline border with zero outer drop shadow; floating overlays use backdrop scrim + offset blur shadow.

## Shapes

- **Pills (`9999px`):** Primary and secondary action buttons, horizontal swipe filter chips, partner status badges, and deadline countdown tags—echoing Spotify's tactile transport controls.
- **Playlist & Shelf Containers (`16px`):** City Plan cards, Netflix shelf cards, and active application containers.
- **Thumbnails & Inputs (`12px`):** Square `48px–56px` `<CoverArt>` tracklist thumbnails, form inputs, selects, and nested note wells.
- **Mobile Bottom Sheets (`24px` top corners):** Slide-up drawers (`rounded-t-[24px]`) with a centered `40px × 4px` grab handle bar on viewports below `768px`.
- **Zero One-Sided Stripes:** Never use `border-l-4` or vertical side bars on cards or active nav links; indicate selection via tonal fill (`#232327`) and leading icon color (`#D47E52`).

## Components

### Buttons
Friendly, high-contrast pill affordances with `≥40px` desktop and `≥44px` mobile hit targets.
- **Shape:** Full pill (`9999px` radius).
- **Primary:** Kiln Terracotta fill (`#D47E52`) with Velvet Charcoal ink (`#111113`), `600` weight `12px–13px` label, `10px 18px` padding.
- **Hover / Focus:** Shifts to `#E08B60` (`150ms` ease-out); keyboard `:focus-visible` shows a `2px` `#D47E52` ring with `2px` offset.
- **Secondary / Ghost:** Interactive Slate (`#232327`) or subtle `rgba(255, 255, 255, 0.04)` fill with `1px solid rgba(255, 255, 255, 0.08)` border and `#F5F2EB` label; destructive buttons use subtle coral tint (`rgba(248, 113, 113, 0.12)`) with `#FECACA` label.

### Chips
Compact horizontal-scroll filter pills and partner status tags.
- **Style:** `9999px` radius, `12px` medium sans, `1px` subtle border.
- **State:** Unselected filter chips rest on `#18181B` with `#A3A3A8` text; selected filter chips commit to `#D47E52` fill with `#111113` ink. Partner chips carry a `6px` identity dot (`#D47E52` Slot 1, `#7C90B8` Slot 2).

### Cards / Containers
Tactile dark-vinyl surfaces that group related tracks without nested box clutter.
- **Corner Style:** `16px` outer container radius; `12px` inner sunken wells.
- **Background:** `#18181B` resting card over `#111113` canvas; `#141417` for recessed checklist/private-note drawers.
- **Shadow Strategy:** Flat at rest (tonal contrast + `rgba(255, 255, 255, 0.06)` border).
- **Internal Padding:** `16px` on mobile, `24px` on desktop.

### Inputs / Fields
Calm recessed wells that prevent mobile browser zoom on focus.
- **Style:** `#141417` background, `1px solid rgba(255, 255, 255, 0.08)` border, `12px` radius, `min-h-[44px]` on mobile (`16px` mobile font-size, `14px` desktop), `#D47E52` caret.
- **Focus:** Border transitions to `rgba(212, 126, 82, 0.65)` with a soft `0 0 0 3px rgba(212, 126, 82, 0.14)` halo.
- **Empty / Null Data Trigger:** Dashed `1px` pill (`rgba(255, 255, 255, 0.14)`) rendering verbatim `"Not found — add manually"`, shifting to terracotta tint on hover.

### Navigation
- **Desktop Rail:** `240px` fixed `#141417` sidebar; items use `12px` radius (`13px` medium sans), resting in `#A3A3A8`, active in `#232327` fill with `#F5F2EB` text and `#D47E52` icon.
- **Top Header:** Houses `<LockInLogo variant="horizontal" />` top-right on desktop (`64px` height) and dead-center on mobile (`56px` height).
- **Mobile Tab Bar:** Fixed 5-column bottom bar (`#111113/95` + backdrop blur), `≥44px` tap targets, active icon in `#D47E52` and label in `#F5F2EB`.

### Playlist City Card & Tracklist Row
Each City Plan opens with a Spotify-style header (`96px–128px` square `<CoverArt>` city photo, soft ambient radial wash, `Newsreader` city title, living-cost & PSW pills, and pill actions) followed by `1px` hairline-separated university rows (`48px` square `<CoverArt>` campus thumbnail, title + degree, side-by-side Shabih & Shifa status pills, `tabular-nums` deadline + `<FxAmount>` tuition, and expandable inline checklist/notes drawer).

### Responsive Bottom Sheet & Side Drawer
`Modal` (`variant="drawer"` and `variant="dialog"`) adapts structurally by viewport: below `768px` it slides up from the bottom edge (`max-h-[88dvh]`, `rounded-t-[24px]`, top grab handle, sticky action footer); at `768px+` drawers dock flush right (`max-w-xl`, full height) so form editing feels native on both phone and laptop.

## Do's and Don'ts

### Do:
- **Do** render unknown or missing database values verbatim via `<EmptyNull>` (`"Not found — add manually"`), never `$0` or invented placeholders.
- **Do** exclude `Not Applying` tracks from active application counts, progress bars, deadline alerts, and `/my-applications`.
- **Do** keep `<LockInLogo variant="horizontal" />` top-center on mobile and top-right on desktop, using transparent SVG rendering without rectangular boxes.
- **Do** enforce `≥44px` tap targets and `16px` mobile input text across sheets, filter pills, and bottom navigation.

### Don't:
- **Don't** revert to `zinc-950` (`#09090B`), `indigo-500` buttons, or 3–4 box SaaS KPI stat grids at the top of operational views.
- **Don't** place uppercase eyebrow/kicker labels above headings or add one-sided colored border stripes (`border-l-*`) to cards or nav items.
- **Don't** use `Newsreader` serif inside buttons, status pills, form inputs, or numeric data columns.
- **Don't** block page rendering or `/discover` search on external cover-image fetches; always rely on `<CoverArt>`'s instant deterministic monogram fallback.
