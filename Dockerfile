FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/dashboard/package.json ./apps/dashboard/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
RUN npm ci
COPY tsconfig.json ./
COPY apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY apps/api/src ./apps/api/src
COPY apps/dashboard/tsconfig.json apps/dashboard/vite.config.ts apps/dashboard/index.html ./apps/dashboard/
COPY apps/dashboard/src ./apps/dashboard/src
COPY packages/contracts/src ./packages/contracts/src
COPY scripts/build.mjs scripts/build-api.mjs ./scripts/
RUN npm run build && npm prune --omit=dev
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/dashboard/package.json ./apps/dashboard/package.json
COPY --from=build --chown=node:node /app/apps/dashboard/dist ./apps/dashboard/dist
COPY --from=build --chown=node:node /app/packages/contracts ./packages/contracts
COPY --chown=node:node deployment/release.json ./deployment/release.json
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]
