FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN DATABASE_URL=postgresql://build@localhost/build npx prisma generate && npm run build

FROM node:22-alpine
RUN apk add --no-cache openssl postgresql-client
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/src ./src
COPY --from=build --chown=node:node /app/package*.json /app/tsconfig.json /app/prisma.config.ts ./
RUN mkdir /app/backups && chown node:node /app/backups
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>{if(!r.ok||(await r.json()).database!=='connected')process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
