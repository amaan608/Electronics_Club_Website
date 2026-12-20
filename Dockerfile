# Electronics Club website — Next.js (standalone)
# Build:  docker build -t electronics-club .
# Run:    docker run --env-file .env -p 3000:3000 electronics-club

# The deploy passes a mirror here when Docker Hub is unreachable (.github/scripts/pick-base-image.sh)
ARG NODE_IMAGE=node:26-alpine

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Keeps npm's downloads working on the campus network (see the script)
COPY scripts/classic-tls.cjs /opt/classic-tls.cjs
ENV NODE_OPTIONS=--require=/opt/classic-tls.cjs
RUN npm ci

FROM ${NODE_IMAGE} AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

FROM ${NODE_IMAGE} AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

COPY scripts/classic-tls.cjs /opt/classic-tls.cjs

USER nextjs
EXPOSE 3000

# Same for the site's own outgoing connections, such as Google sign-in
CMD ["node", "--require", "/opt/classic-tls.cjs", "server.js"]
