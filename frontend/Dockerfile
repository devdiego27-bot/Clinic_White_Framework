# Imagem do frontend + agenda PWA embutida (varredura 5).
# Antes a PWA vinha de bind mount ./agenda-pwa/dist no compose: esse
# dist é gitignored, não existe no clone da VPS, o Docker criava um
# diretório vazio por cima da PWA da imagem e o nginx respondia
# 403 Forbidden em /agenda-app/. Agora a PWA é construída aqui dentro
# (contexto de build = raiz do repositório) e nenhum mount a sombreia.
FROM node:24-bookworm-slim AS build-frontend

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./

RUN npm ci

COPY frontend/ ./

ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build && rm -rf dist/agenda-app


FROM node:24-bookworm-slim AS build-agenda

WORKDIR /app

COPY agenda-pwa/package.json agenda-pwa/package-lock.json ./

RUN npm ci

COPY agenda-pwa/ ./

# Ícones PNG não estão no repositório (push sem binários): gerar no build.
RUN node scripts/gerar-icones.mjs && npm run build


FROM nginx:1.27-alpine

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build-frontend /app/dist /usr/share/nginx/html
COPY --from=build-agenda /app/dist /usr/share/nginx/html/agenda-app
RUN chmod -R a+rX /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
