# Stage 1: Build the production bundle with Node 22 and pnpm
FROM node:22-alpine AS builder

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

# Stage 2: Serve with lightweight Nginx
FROM nginx:alpine

# Remove default static files
RUN rm -rf /usr/share/nginx/html/*

# Copy built artifacts from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy custom Nginx configuration and shared security headers snippet
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
