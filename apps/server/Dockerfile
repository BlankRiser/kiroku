FROM node:26-slim AS builder
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

COPY . .
RUN --mount=type=secret,id=web_env,target=/app/apps/web/.env.local,required=false \
    --mount=type=secret,id=server_env,target=/app/apps/server/.env.local,required=false \
    --mount=type=cache,target=/root/.bun/install/cache \
    bun install

ENV NODE_ENV=production
RUN --mount=type=secret,id=web_env,target=/app/apps/web/.env.local,required=false \
    --mount=type=secret,id=server_env,target=/app/apps/server/.env.local,required=false \
    cd apps/server && bun run build

FROM oven/bun:1-slim AS runner
WORKDIR /app

COPY --from=builder /app/package.json /app/bun.lock /app/
COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/packages /app/packages
COPY --from=builder /app/apps/server /app/apps/server

WORKDIR /app/apps/server
ENV NODE_ENV=production
EXPOSE 3000

CMD ["sh", "-c", "cd /app/packages/db && bunx drizzle-kit push --force && cd /app/apps/server && exec bun run dist/index.mjs"]
