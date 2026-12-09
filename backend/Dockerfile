FROM node:24-bookworm-slim

ENV NODE_ENV=production
ENV OPEN_PDF_SIGN_JAR=/app/open-pdf-sign/open-pdf-sign.jar

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        openjdk-17-jre-headless \
        ca-certificates \
        curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

COPY prisma ./prisma

RUN npx prisma generate

COPY docker-entrypoint.sh /app/docker-entrypoint.sh

COPY . .

# Client do REGISTRO (banco central de metadados). Sem ele, o painel do
# Diego e a resolução por domínio não funcionam.
RUN npx prisma generate --schema prisma-registro/schema.prisma

RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh
# O sed acima é defesa em profundidade junto com o .gitattributes:
# mesmo que o clone no Windows traga o script em CRLF, o build
# normaliza para LF antes de executar (visto em 2026-12-09).

RUN mkdir -p /app/open-pdf-sign \
    && curl \
        --fail \
        --location \
        --retry 3 \
        --retry-delay 2 \
        --output /app/open-pdf-sign/open-pdf-sign.jar \
        https://github.com/open-pdf-sign/open-pdf-sign/releases/latest/download/open-pdf-sign.jar \
    && java -version \
    && java -jar /app/open-pdf-sign/open-pdf-sign.jar --version

RUN npm prune --omit=dev

EXPOSE 3333

# O entrypoint espera o Postgres, roda as migrations (REGISTRO, banco
# principal e tenants) e só então inicia o servidor.
ENTRYPOINT ["/app/docker-entrypoint.sh"]