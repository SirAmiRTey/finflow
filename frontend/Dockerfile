# Stage 1: Build the production bundle with Node 22 and pnpm
FROM node:26-alpine AS builder

WORKDIR /app

# Enable corepack and prepare pinned pnpm
RUN corepack enable && corepack prepare pnpm@10.5.2 --activate

# Copy package specifications and lockfile
COPY package.json pnpm-lock.yaml ./

# Configure pnpm to allow esbuild build scripts and install dependencies cleanly
RUN pnpm config set only-built-dependencies esbuild && pnpm install --frozen-lockfile

# Copy source code and configuration files
COPY . .

# Build production assets
RUN pnpm build

# Stage 2: Serve with non-root unprivileged Nginx
FROM nginxinc/nginx-unprivileged:1.27-alpine

USER root

# Remove default static files and prepare snippets directory
RUN rm -rf /usr/share/nginx/html/* && mkdir -p /etc/nginx/snippets

# Copy built artifacts, custom Nginx configuration, and shared security headers snippet
COPY --from=builder --chown=101:101 /app/dist /usr/share/nginx/html
COPY --chown=101:101 nginx.conf /etc/nginx/conf.d/default.conf
COPY --chown=101:101 nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf
RUN chmod 755 /etc/nginx/snippets && chmod 644 /etc/nginx/conf.d/default.conf /etc/nginx/snippets/security-headers.conf

USER 101

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["wget", "-qO-", "http://127.0.0.1:8080/healthz"]

CMD ["nginx", "-g", "daemon off;"]
