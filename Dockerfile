FROM node:26-alpine AS base
WORKDIR /app
RUN npm install -g pnpm@10.29.3
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/engine/package.json packages/engine/
COPY packages/civilization/package.json packages/civilization/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/

FROM base AS site
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN pnpm build

FROM base
RUN pnpm install --frozen-lockfile --prod --filter "@inthistown/server..." && mkdir /data && chown node /data
COPY packages/engine/src packages/engine/src
COPY packages/civilization/src packages/civilization/src
COPY apps/server/src apps/server/src
COPY --from=site /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "apps/server/src/main.ts"]
