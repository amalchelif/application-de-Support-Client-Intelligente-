# AI Customer Support Platform (Monorepo)

Production-ready monorepo for an AI-powered customer support system with:
- Admin dashboard for support teams
- Embeddable website widget for end users
- Ecommerce demo app for end-to-end testing
- Convex backend with RAG, auth-aware APIs, and integrations

This repository is built with pnpm workspaces + Turborepo and is designed to run locally or deploy to Vercel + Convex.

## What This Project Does

- Handles customer conversations through chat and voice interfaces
- Grounds answers using indexed knowledge files and catalog updates
- Supports organization-based access with Clerk
- Syncs ecommerce catalog updates through secure webhook flow
- Provides billing/integrations foundations for SaaS usage

## Monorepo Structure

### Apps

- apps/web: Admin dashboard (auth, conversations, billing, integrations, knowledge base, embed script endpoint)
- apps/widget: Embeddable support widget used on customer websites
- apps/laytek: Ecommerce storefront/demo app used to validate widget + support flows

### Packages

- packages/backend: Convex backend (schema, queries, mutations, actions, HTTP routes)
- packages/ui: Shared UI components and styles
- packages/eslint-config: Shared lint config
- packages/typescript-config: Shared TS configs

## Core Technology

- Next.js (App Router)
- TypeScript
- Convex
- Clerk
- Groq (generation)
- Hugging Face (embeddings/OCR)
- LiveKit (voice runtime)
- Stripe (billing foundation)
- Turborepo + pnpm workspaces

## Quick Start

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Create app/backend env files from your deployment values (examples are project-specific):
- apps/web/.env.local
- apps/widget/.env.local
- apps/laytek/.env
- packages/backend/.env.local

### 3. Run development

```bash
pnpm dev
```

Or run a specific app:

```bash
pnpm --filter web dev
pnpm --filter widget dev
pnpm --filter laytek dev
```

### 4. Build

```bash
pnpm build
```

## Deployment Model

- Backend: Convex production deployment
- Frontend apps: separate Vercel projects
	- web rootDirectory: apps/web
	- widget rootDirectory: apps/widget
	- laytek rootDirectory: apps/laytek

## Production URLs

- Web Admin: https://web-six-zeta-28.vercel.app
- Widget App: https://widget-murex-eight.vercel.app
- Laytek Demo Store: https://laytek.vercel.app

## Security and Operational Notes

- Keep secrets in environment variables, never hardcoded
- Rotate any key that appears in logs/screenshots/shared channels
- Catalog webhook supports HMAC signature verification and replay protection
- Local planning docs are intentionally excluded from Git tracking (see .gitignore)

## Contribution

1. Create a feature branch.
2. Keep changes scoped to one concern.
3. Run build/tests before opening PR.
4. Document relevant behavioral/deployment changes in project docs.
