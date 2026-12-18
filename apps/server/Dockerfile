FROM oven/bun:1 AS builder
WORKDIR /app

COPY . .
RUN --mount=type=secret,id=web_env,target=/app/apps/web/.env.local,required=false \
    --mount=type=secret,id=server_env,target=/app/apps/server/.env.local,required=false \
    --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

ENV NODE_ENV=production
RUN --mount=type=secret,id=web_env,target=/app/apps/web/.env.local,required=false \
    --mount=type=secret,id=server_env,target=/app/apps/server/.env.local,required=false \
    cd apps/server && bun build --compile --no-compile-autoload-dotenv --minify --bytecode ./src/index.ts --outfile /app/server

FROM gcr.io/distroless/cc-debian12 AS runner
WORKDIR /app

COPY --from=builder /app/server /app/server
COPY --from=builder /app/packages/db/src/migrations /app/migrations

ENV NODE_ENV=production
ENV MIGRATIONS_DIR=/app/migrations
EXPOSE 3000

CMD ["/app/server"]
