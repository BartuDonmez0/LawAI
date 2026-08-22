# LawAI sunucusu — üretim imajı
# NOT: Foundry Local'ın GPU (CUDA) hızlandırması için host'ta NVIDIA Container Toolkit kurulu
# olmalı ve container "--gpus all" (docker) veya bir GPU device plugin (k8s) ile başlatılmalı.
# GPU olmadan da çalışır (LAWAI_MOCK_LLM=1 veya CPU çıkarımı ile, daha yavaş).

FROM node:20-bookworm-slim AS deps
WORKDIR /app
# better-sqlite3 gibi native modüller için derleme araçları (prebuild bulunamazsa gerekir)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

FROM node:20-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000

# better-sqlite3'ün Linux native binary'sini çalıştırmak için gerekli paylaşımlı kütüphaneler
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY public ./public
COPY docs ./docs

# data/ kalıcı olmalı — docker-compose.yml veya k8s PVC ile dışarıdan bağlanır
RUN mkdir -p data

EXPOSE 3000

# İlk açılışta admin/avukat hesaplarını oluşturur (varsa dokunmaz), sonra sunucuyu başlatır
CMD ["sh", "-c", "node src/auth/seedAdmin.js && node src/server.js"]
