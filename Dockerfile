FROM node:22.22.0-bookworm-slim AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN npx --yes bun@1.4.5 install --frozen-lockfile --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 EXPO_DATA_DIR=/data EXPO_SECURE=1
RUN mkdir -p /data && chown node:node /data
COPY --from=build /app/.output/ ./.output/
USER node
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
