# 04 · ArbeitsZeit — Technology Stack, OpenAPI & Authentication Options

> **Status:** **Approved & Locked (`BE-001` Done)**
>
> **Confirmed Stack:**
> - **Backend:** **.NET 9** (ASP.NET Core Web API + `Npgsql` / EF Core 9 + native **OpenAPI 3.1** `/openapi/v1.json`) in `apps/api/`
> - **Authentication:** **Keycloak** (self-hosted EU Docker container, OAuth 2.1 / OIDC, Passkeys + 2FA, zero per-user fees)
> - **Database:** **PostgreSQL 16+** with Row-Level Security (`database/001_create_schema.sql`)
> - **Frontend:** Decoupled React + Vite + TypeScript PWA (`apps/web/`) with **local Tailwind CSS**, self-hosted fonts (**zero external sources in code**), and generated OpenAPI 3.1 client (`openapi-typescript` / `openapi-fetch`)
> - **Runtime & Hosting:** Local **Docker Compose** (OrbStack on macOS) → dedicated German/EU **VPS** with Caddy TLS 1.3

---

## 1. Backend Architecture (`.NET` — Recommended!)

Using **.NET 9 (ASP.NET Core Web API)** is an **excellent** fit for a German healthcare/HR SaaS:
- **Native OpenAPI 3.1:** Built-in `Microsoft.AspNetCore.OpenApi` + `Scalar` generates a crisp, typed `openapi.json` directly from C# records and endpoints.
- **PostgreSQL + RLS:** `Npgsql` + **Entity Framework Core 9** with a clean `TenantSessionInterceptor` automatically sets `app.current_practice_id` on every DB connection for bulletproof PostgreSQL Row-Level Security (D1).
- **Pure Compliance Domain Library:** All German legal logic (`ArbZG`, `JArbSchG`, `BUrIG`, NRW holiday engine) lives in a standalone `ArbeitsZeit.Compliance` C# class library with zero framework dependencies and fast xUnit table-driven tests (including `Europe/Berlin` DST edge cases).
- **Clean Architecture Layout:**
  - `ArbeitsZeit.Api` (HTTPS endpoints, OpenAPI 3.1, Auth/RBAC middleware)
  - `ArbeitsZeit.Application` (Use cases, DTOs, FluentValidation)
  - `ArbeitsZeit.Compliance` (Pure German labor law & NRW holiday engine)
  - `ArbeitsZeit.Infrastructure` (EF Core, PostgreSQL RLS, PDF/AVV generator)

---

## 2. Frontend Options (Decoupled via OpenAPI 3.1 + HTTPS)

Because the frontend communicates **exclusively** via the generated OpenAPI client over HTTPS, you can choose the best UI stack independently of `.NET`:

| Option | Strengths | Trade-offs | Fit for "Easy, Sexy, Mobile-First MFA App" |
|---|---|---|---|
| **Option F1: React 19 + Vite + TypeScript (PWA) + Tailwind** *(Recommended)* | Fastest SPA feel, ultra-smooth mobile animations, massive ecosystem, easy PWA install on iPhone/Android, seamless `openapi-typescript` client generation, already prototyped in this repo. | Client-side only (no SSR — not needed behind login anyway!). | **Best Fit (9.5/10)** — consumer wellness-app polish with zero bloat. |
| **Option F2: Vue 3 + Vite + TypeScript (PWA)** | Very approachable template syntax, clean reactivity, great mobile performance, easy `openapi-typescript` support. | Smaller UI component ecosystem than React. | **Strong Fit (8.5/10)** — great if you prefer Vue's HTML-like templates. |
| **Option F3: Next.js (React)** | Full-stack SSR + built-in BFF proxy routes for cookies. | Adds a Node.js server layer you don't really need when `.NET` is already your backend. | **Moderate Fit (7/10)** — extra deployment complexity for an authenticated app. |
| **Option F4: Blazor WebAssembly / Auto** | 100% C# full-stack. | Heavier initial mobile download (WASM), less fluid consumer-grade mobile animations & ecosystem compared to React/Tailwind. | **Lower Fit (6/10)** — harder to achieve the ultra-light consumer-app feel. |

---

## 3. State-of-the-Art Authentication Options (Multi-Tenant + DSGVO)

For a modern German HR SaaS handling employee data across multiple practices, **do not roll your own password hashing & session logic**. Here are the 4 best state-of-the-art **OAuth 2.1 / OIDC** options:

| Option | How It Works | DSGVO & Hosting | Pros | Cons |
|---|---|---|---|---|
| **Option A1: Keycloak (Self-Hosted in Germany/EU)** *(Recommended for full DSGVO control)* | Dedicated open-source OIDC/OAuth 2.1 server (supports Passkeys/WebAuthn, TOTP 2FA, Magic Links, Multi-Tenant Organizations). | **100% German/EU data sovereignty** (Hetzner / Azure Frankfurt), zero US sub-processors. | Zero per-user license fees, native Passkeys & MFA, gold standard for German healthcare/public SaaS. | Requires running 1 managed container + DB (easy on Hetzner/Azure). |
| **Option A2: Microsoft Entra External ID (Azure Germany)** | Managed enterprise OIDC/OAuth 2.1 identity service hosted in **Azure Germany West Central (Frankfurt)**. | Strong EU data boundary + standard Microsoft AVV. | Native `.NET` (`Microsoft.Identity.Web`) integration, zero auth server maintenance, built-in 2FA/Passkeys. | UI customization is more rigid; Azure pricing scales with MAUs. |
| **Option A3: ASP.NET Core Identity + OpenIddict (Inside `.NET`)** | Built directly into your `.NET` solution using OpenIddict (certified OAuth 2.1 / OIDC server) + PostgreSQL. | **100% EU**, single deployment unit, zero external vendor. | No extra container to manage, full custom Fresh Botanical login UI, Passkeys/2FA supported in .NET 9. | You own auth upgrades & security patching directly. |
| **Option A4: Auth0 / Clerk (EU Tenant)** | Managed SaaS auth with polished prebuilt login widgets. | EU region available, but US parent company (requires careful AVV/SCC review for German doctors). | Fastest initial setup (1 hour). | Per-user pricing gets expensive; US parent company can trigger questions from German Datenschutzbeauftragte. |

### Recommended Token & Session Pattern (State-of-the-Art Security)
- **OAuth 2.1 Authorization Code Flow + PKCE** over **HTTPS (TLS 1.3)**.
- **Never store long-lived JWTs in `localStorage`** (XSS risk). Instead use either:
  - **BFF Pattern (Backend-for-Frontend):** `.NET` issues an **`HttpOnly`, `Secure`, `SameSite=Strict`** encrypted session cookie; or
  - **Short-lived in-memory Access Token (5–10 min)** + `HttpOnly` Refresh Token rotation.
- **Tenant-Scoped Claims:** Every authenticated token carries `sub`, `practice_id`, and `role` (`praxisleitung`, `teamleitung`, `mitarbeiterin`). The `.NET` API validates the signature, enforces RBAC policies, and sets PostgreSQL RLS (`app.current_practice_id`) automatically.
- **Passkeys (FaceID / TouchID) + 2FA:** Seamless biometric login on MFA smartphones, mandatory 2FA for `Praxisleitung`.

---

## 4. German DSGVO Hosting Options (EU / Germany Only)

| Provider | Location | Strengths | Best For |
|---|---|---|---|
| **Hetzner Cloud (Germany)** *(Best Value + DSGVO)* | Nürnberg / Falkenstein (100% German company, ISO 27001, instant AVV) | Very low cost, fast NVMe servers, zero US CLOUD Act concerns, easy Docker/Coolify/Kubernetes. | Bootstrapped / lean German SaaS with strict DSGVO requirements. |
| **Azure Germany West Central** | Frankfurt am Main | Native `.NET` App Service / Container Apps, Managed PostgreSQL Flexible Server, Enterprise compliance. | Teams already familiar with Microsoft / `.NET` enterprise cloud. |
| **STACKIT / IONOS Cloud** | Germany | Sovereign German cloud tailored to healthcare & public sector. | Scaling into larger MVZ chains requiring sovereign cloud certificates. |

---

## 5. Summary Recommendation & Decision Checklist

| Decision Area | Recommended Choice | Alternatives to Pick From |
|---|---|---|
| **Backend** | **.NET 9 (ASP.NET Core Web API + EF Core + Npgsql)** | — (aligned with your `.NET` experience) |
| **API Contract** | **OpenAPI 3.1 over HTTPS** + auto-generated TypeScript client (`openapi-typescript`) | — (strict frontend/backend separation) |
| **Database** | **PostgreSQL 16+ with Row-Level Security (RLS)** | — (gold standard for multi-tenant DSGVO) |
| **Frontend** | **Option F1: React + Vite + TypeScript (PWA) + Tailwind** | F2 (Vue 3), F3 (Next.js), F4 (Blazor) |
| **Authentication** | **Option A1: Keycloak (EU)** *or* **Option A3: OpenIddict in `.NET`** (with Passkeys + 2FA + `HttpOnly` cookies) | A2 (Entra External ID), A4 (Auth0/Clerk EU) |
| **Hosting** | **Hetzner Cloud (Germany)** or **Azure Frankfurt** | STACKIT / IONOS |

> **Next Step:** Review the 4 documents in `docs/architecture/` and confirm your preferred **Frontend (F1–F4)**, **Auth (A1–A4)**, and **Hosting** choices. Once confirmed, we will align the decoupled frontend to the OpenAPI 3.1 contract and scaffold the `.NET 9` backend!
