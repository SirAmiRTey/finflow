# Stage 1: Build the production bundle
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency specifications
COPY package*.json ./

# Install dependencies cleanly
RUN npm ci || npm install

# Copy source code and configurations
COPY . .

# Build production assets
RUN npm run build

# Generate build version metadata
RUN echo "{\"commit\":\"3bf3220\",\"build_timestamp\":\"$(date -u +'%Y-%m-%dT%H:%M:%SZ')\"}" > /app/dist/version.json

# Stage 2: Serve with lightweight Nginx
FROM nginx:alpine

# Remove default static files
RUN rm -rf /usr/share/nginx/html/*

# Copy built artifacts from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Validate that modern index.html exists and is properly populated
RUN test -s /usr/share/nginx/html/index.html || (echo "ERROR: index.html not found or empty in /usr/share/nginx/html" && exit 1)

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
