# `@kiroku/config`

Shared workspace TypeScript configuration package.

## What It Provides

- **`tsconfig.base.json` ([`tsconfig.base.json`](./tsconfig.base.json))**: Strict TypeScript compiler defaults shared across all `apps/*` and `packages/*` (`strict`, ESM module resolution, incremental/composite build friendliness).

## Usage

Extended by individual `tsconfig.json` files across apps and packages:

```json
{
  "extends": "@kiroku/config/tsconfig.base.json"
}
```
