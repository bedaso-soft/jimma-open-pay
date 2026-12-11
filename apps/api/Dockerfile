FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json

RUN npm ci --workspace=api --include-workspace-root --omit=dev

COPY apps/api ./apps/api

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

CMD ["node", "apps/api/src/server.js"]
