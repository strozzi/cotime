# 05 · ArbeitsZeit — HTML5 & PWA Implementation Plan

> **Design Lock:** The **Fresh Botanical Clinical-Spa** color palette (`docs/design/tokens.json`), typography (`Plus Jakarta Sans`), card geometry (`20px` radius), and calm German tone (`de-DE`) are **approved and locked**. All HTML & PWA implementation must preserve these exact visual tokens.

---

## 1. Progressive Web App (PWA) Goals for Medical Practice Staff

Most MFAs access **ArbeitsZeit** on personal or practice smartphones (`iOS Safari` & `Android Chrome`) while Praxisleitung uses a reception/office desktop browser. A **PWA** delivers native-app feel with zero App Store friction:
- **1-Tap Home Screen Install:** Custom botanical leaf-clock app icon (`192×192`, `512×512`, `apple-touch-icon` `180×180`), `display: "standalone"`, porcelain theme color `#F7F9F7`.
- **Instant Launch & Offline Resilience:** App shell + last-synced weekly schedule (`Wochenplan`) and vacation balance remain readable even in basement exam rooms with weak signal.
- **Zero Sensitive Data Left Behind:** Service Worker caches **only static UI assets** (HTML/CSS/JS/fonts/icons) — **never** caches sensitive HR/DSGVO API responses in shared browser storage without strict logout purge.

---

## 2. Semantic HTML5 & Mobile-First Architecture

1. **Viewport & Safe Areas (iPhone Notch / Home Indicator):**
   - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />`
   - `<meta name="theme-color" content="#F7F9F7" />`
   - `<meta name="apple-mobile-web-app-capable" content="yes" />`
   - `<meta name="apple-mobile-web-app-status-bar-style" content="default" />`
   - Bottom tab bar uses `padding-bottom: env(safe-area-inset-bottom)` so taps never collide with the iOS home bar.
2. **Semantic Landmarks & Accessibility (WCAG 2.1 AA):**
   - Single `<h1>` per screen, `<header>`, `<nav aria-label="...">`, `<main>`, `<section>`, `<dialog role="dialog" aria-modal="true">`.
   - Minimum `44×44px` touch targets on all mobile buttons, calendar day pills, and steppers.
   - Verified contrast ratios: `#1F2D28` on `#FFFFFF` (14.4:1), `#3A6B5C` on `#FFFFFF` (6.1:1), `#B85C45` on `#FDEEE8` (4.6:1).
   - `tabular-nums` (`font-variant-numeric: tabular-nums`) on all hours, vacation balances, and dates.
3. **Self-Hosted Fonts (DSGVO Requirement!):**
   - **Important:** Do **not** load Google Fonts from `fonts.googleapis.com` in production (German DSGVO courts ruled external Google Font requests leak user IP addresses without consent).
   - Bundle `Plus Jakarta Sans` (`@fontsource/plus-jakarta-sans` WOFF2 files) directly inside the PWA bundle!

---

## 3. PWA Manifest & Service Worker Strategy

### 3.1 `public/manifest.webmanifest`
```json
{
  "name": "ArbeitsZeit — Praxis-Mitarbeiterverwaltung",
  "short_name": "ArbeitsZeit",
  "lang": "de-DE",
  "start_url": "/",
  "display": "standalone",
  "orientation": "portrait-primary",
  "background_color": "#F7F9F7",
  "theme_color": "#3A6B5C",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```

### 3.2 Service Worker (`vite-plugin-pwa` + Workbox)
- **App Shell (Precache):** HTML, JS, CSS, self-hosted WOFF2 fonts, SVG icons → instant load (`CacheFirst` with automatic versioned updates).
- **OpenAPI Data Calls (`/api/v1/*`):** `NetworkOnly` by default for strict DSGVO hygiene (no sensitive employee data persisted on shared practice tablets after logout). Optional `NetworkFirst` in-memory TanStack Query cache cleared immediately on `logout()`.
- **Update Prompt:** Calm, non-intrusive toast in soft sage: `"Neue Version verfügbar · Jetzt aktualisieren"`.

---

## 4. OpenAPI 3.1 ↔ Frontend Implementation Workflow

1. **Strict Separation:** Frontend lives in `apps/web` (deployed as static HTTPS bundle); `.NET 9` API lives in `apps/api` (HTTPS TLS 1.3).
2. **Typed Client Generation:**
   - Export `openapi.json` from `.NET 9`.
   - Run `openapi-typescript openapi.json -o src/api/schema.d.ts` + `openapi-fetch`.
   - All API calls use typed hooks (`TanStack Query`) with `credentials: "include"` (`HttpOnly`, `Secure`, `SameSite=Strict` cookies).
3. **Security Headers on Frontend Host:**
   - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
   - `Content-Security-Policy`: `default-src 'self'; connect-src 'self' https://api.arbeitszeit.de https://auth.arbeitszeit.de; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:;`
   - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.

---

## 5. Phased Frontend Build Checklist (v1: A1–A4, D1–D4)

| Sprint | Deliverable | Key Screens |
|---|---|---|
| **Sprint 1** | PWA shell, self-hosted `Plus Jakarta Sans`, locked Botanical tokens, OIDC Login + Practice Picker | `V1-01` Login, App Shell (Mobile Bottom Nav + Desktop Sidebar) |
| **Sprint 2** | **A1** Digitale Mitarbeiterakte (Light) + **D2** Role-based visibility | `V1-03` Team List & Employee Contract/Vacation Editor |
| **Sprint 3** | **A2** Weekly Practice Schedule + NRW 11 Bank Holidays + ArbZG pre-publish checks | `V1-04` Mobile & Desktop Weekly Schedule (`KW`) |
| **Sprint 4** | **A3** Vacation Balance Ring, NRW-aware Request Calendar, Manager Config & 1-Tap Approval + **A4** DSGVO-safe eAU | `V1-02` Dashboard, `V1-05`, `V1-06`, `V1-07` |
| **Sprint 5** | **D3/D4** Datenschutz, AVV Download, Art. 15 Export, Art. 17 Löschkonzept, Audit-Log + Lighthouse PWA Audit (≥95) | `V1-08` Datenschutz & DSGVO Center |
