# Lilyco AI Image Architecture

## Goal
Provide a commercial-grade, self-hosted AI image creation & local browser image toolkit for the Lilyco ecosystem (benchmarked against `2x.nz`'s `/create/` suite), with zero AGPL dependencies, strict TypeScript/Worker validation, and native Lilyco SSO + dual-wallet points integration.

## Design & Why
- **Config-driven Model Catalog (`config/models.toml`)**: Pricing (`points_cost`), bonus-point eligibility (`allow_bonus_points`), and upstream model identifiers are externalized in TOML and enforced via `scripts/check-catalog.mjs` in CI.
- **Dual-Wallet Anti-Abuse Boundary**: High-cost cloud models (`Nano Banana`, `Flux 1.1 Pro`, `Seedream 5 Flash`, `GPT Image 1`) require paid points (`allow_bonus_points = false`), while low-cost anime models (`Anima`) accept bonus/check-in points (`allow_bonus_points = true`), preventing free-credit arbitrage.
- **Zero-Trust Worker API (`worker/`)**:
  - Delegates authentication to `lilyco-account` (`GET /api/v1/account/session`).
  - Validates model allowlist, aspect-ratio allowlist, prompt length (`<= 2000`), and per-user `idempotency_key` before calling upstream.
  - Graceful fallback: when `IMAGE_API_KEY` or `LLM_API_KEY` is absent, degrades cleanly to preview rendering and built-in style prompt expansion without crashing.
- **Modular Frontend (`web/`)**:
  - React 19 + TypeScript strict mode + Tailwind v4.
  - Pure browser-side Canvas compression/conversion (`ToolsTab`) requires zero backend compute and zero credits.
  - Verified across 4 breakpoints (`320 / 390 / 768 / 1440px`) with zero horizontal overflow, `>= 44px` touch targets, and `>= 16px` mobile inputs.
