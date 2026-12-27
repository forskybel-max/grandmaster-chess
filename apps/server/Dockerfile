FROM node:22-alpine
WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/

RUN npm install

COPY packages/shared ./packages/shared
COPY apps/server ./apps/server
COPY apps/web ./apps/web

RUN npm run db:generate --workspace=@grandmaster/server
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/server/scripts/start.mjs"]
