# syntax=docker/dockerfile:1
# ----------------------------------------------------
# Stage 1: Build Frontend Assets with Node.js
# ----------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies first (better layer caching)
COPY package*.json ./
RUN npm ci --legacy-peer-deps

# Copy source code and build
COPY . .
ARG VITE_API_URL=https://server.rootstunisia.com
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# ----------------------------------------------------
# Stage 2: Serve with Lightweight Nginx on Port 80
# ----------------------------------------------------
FROM nginx:alpine AS runner

# Remove default Nginx website
RUN rm -rf /usr/share/nginx/html/*

# Copy built static files from builder
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose HTTP port 80
EXPOSE 80

# Health check — fast 5s interval so EasyPanel marks container healthy immediately
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:80/ || exit 1

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
