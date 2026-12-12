# `@kiroku/shared`

Framework-agnostic **Zod schemas, domain constants, and shared pure utilities** consumed by both frontend (`apps/web`) and backend (`@kiroku/db`, `@kiroku/api`).

## What It Provides

- **Schemas ([`src/schemas/memo.ts`](./src/schemas/memo.ts))**:
  - `memoSchema`, `tagSchema`, `tagColorSchema`, `linkPreviewSchema`, `richLinkMetaSchema`, `mapLocationSchema`
  - Preference enums/schemas: `memoPreviewLayoutSchema`, `mapStyleSchema`, `pinCodeSchema`, `privacyStatusSchema`
  - Upcoming section schemas: `noteSchema`, `taskSchema`, `taskPrioritySchema`
- **Constants ([`src/constants/tags.ts`](./src/constants/tags.ts))**: Curated `TAG_COLORS` palette definitions and `isValidTagColor`.
- **Utilities ([`src/utils/`](./src/utils))**:
  - [`commerce.ts`](./src/utils/commerce.ts) — Schema.org `JSON-LD` + OpenGraph/commerce meta extraction (`extractRichMetaFromHtml`), URL-slug fallback builder (`buildUrlSlugFallbackData`), currency/date formatters, and blocked/placeholder title guards
  - [`maps.ts`](./src/utils/maps.ts) — Google Maps URL detection, coordinate/place extraction from URLs and HTML, and map metadata formatters
  - [`urls.ts`](./src/utils/urls.ts) — Markdown URL extraction, link classification (`link`, `youtube`, `tweet`, `pinterest`, `map`, `image`, `video`), HTML entity decoding, and URL normalization
  - [`dates.ts`](./src/utils/dates.ts) — Memo grouping date key and relative label helpers
  - [`tags.ts`](./src/utils/tags.ts) — Tag key sorting and normalization utilities

## Usage

Imported directly by path across `@kiroku/api`, `@kiroku/db`, `@kiroku/query-collections`, and `apps/web` (e.g. `@kiroku/shared/schemas/memo`, `@kiroku/shared/utils/commerce`).
