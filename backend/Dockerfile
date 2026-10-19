# Imagen de la API Fire Stock.
#   build   -> dependencias completas y cliente Prisma generado
#   migrate -> aplica migraciones (también sirve para correr el seed)
#   runtime -> solo dependencias de producción, usuario sin privilegios
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
ENV CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY . .

FROM build AS migrate
ENV NODE_ENV=production
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
# Cliente Prisma generado en la etapa build (la CLI de Prisma no va en esta imagen)
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY *.js ./
COPY routes ./routes
COPY services ./services
COPY lib ./lib
COPY prisma ./prisma
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health >/dev/null || exit 1
CMD ["node", "index.js"]
