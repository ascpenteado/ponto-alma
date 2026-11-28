FROM node@sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8 AS build
WORKDIR /repo/apps/web
ENV NEXT_TELEMETRY_DISABLED=1

COPY apps/web/package.json apps/web/pnpm-lock.yaml ./
RUN corepack pnpm install --frozen-lockfile

COPY apps/web/ ./
COPY tools/galax-manifest/ /repo/tools/galax-manifest/
RUN corepack pnpm build

FROM node@sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=:: PORT=3000

COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./public

USER node
EXPOSE 3000
CMD ["node", "server.js"]
