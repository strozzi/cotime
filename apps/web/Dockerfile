# =============================================================================
# ArbeitsZeit Frontend PWA — Multi-Stage Production Dockerfile
# =============================================================================
# Stage 1: Build static React + Vite + Tailwind bundle with pnpm
FROM node:22-alpine AS builder

WORKDIR /workspace

RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

# Copy workspace manifests first for optimal Docker layer caching
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile

# Copy frontend source and build static bundle
COPY apps/web ./apps/web
RUN pnpm --filter @arbeitszeit/web build

# Stage 2: Serve static bundle via unprivileged Nginx
FROM nginx:1.27-alpine AS runtime

# Remove default site config and apply SPA + security headers config
RUN rm -f /etc/nginx/conf.d/default.conf
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/apps/web/dist /usr/share/nginx/html

# Non-root port 8080 (works cleanly in rootless Docker/OrbStack and hardened VPS)
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
