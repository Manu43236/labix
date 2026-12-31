# LABIX API — NestJS modular monolith. Multi-stage: build with full deps,
# run on a slim Debian image (openssl present for the Prisma query engine).

FROM node:22-bookworm-slim AS builder
WORKDIR /app
# openssl present so Prisma detects the correct engine (debian-openssl-3.0.x).
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
# openssl: Prisma engine. wget: container healthcheck.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl wget \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production

# ponytail: copy the full node_modules (incl. prisma CLI + ts-node) so the
# entrypoint can run `prisma migrate deploy` and the one-off `npm run db:seed`.
# Prune to `--omit=dev` + a bundled prisma only if image size bites on the box.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY package*.json ./
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "dist/main"]
