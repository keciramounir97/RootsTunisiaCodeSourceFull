# syntax=docker/dockerfile:1
# ----------------------------------------------------
# Stage 1: Build NestJS TypeScript application
# ----------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
COPY package*.json tsconfig*.json ./
RUN npm ci --legacy-peer-deps

# Copy source and build
COPY . .
RUN npm run build && mkdir -p public

# ----------------------------------------------------
# Stage 2: Production Runtime
# ----------------------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

# Install production dependencies only
COPY package*.json ./
RUN npm ci --only=production --legacy-peer-deps

# Copy built application from builder stage
RUN mkdir -p public
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/src/db/migrations ./src/db/migrations

# Ensure uploads directory exists
RUN mkdir -p uploads/gallery uploads/books uploads/audios uploads/documents uploads/trees

# Expose backend port 5000
EXPOSE 5000
HEALTHCHECK --interval=10s --timeout=5s --start-period=90s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Start NestJS backend
CMD ["node", "dist/main.js"]
