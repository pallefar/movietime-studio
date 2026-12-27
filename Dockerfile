# Debian 13 provides Blender 4.3 and software OpenGL for headless rendering.
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    blender ca-certificates ffmpeg g++ libembree-dev libgl1-mesa-dri && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV FFMPEG_BIN=/usr/bin/ffmpeg FFMPEG_PATH=/usr/bin/ffmpeg \
    FFPROBE_PATH=/usr/bin/ffprobe NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# A TLS-inspecting build host may supply --secret id=proxy_ca,src=/path/to/ca.pem.
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi && \
    npm ci --no-audit --no-fund

# Workbench loads the headless EGL driver dynamically on hosts without a display.
RUN apt-get update && apt-get install -y --no-install-recommends libegl1 libegl-mesa0 && \
    rm -rf /var/lib/apt/lists/*

COPY . .
RUN npm run build:previz && npm run build:world && npm run build:cinema && npm run build

ENV NODE_ENV=production
ENV PORT=3100
EXPOSE 3100
CMD ["npm", "run", "start"]
