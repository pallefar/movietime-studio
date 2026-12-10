FROM node:22-alpine AS base
RUN apk add --no-cache ffmpeg

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3100
EXPOSE 3100

CMD ["npm", "run", "start"]
