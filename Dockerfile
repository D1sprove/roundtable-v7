FROM node:24-bookworm-slim
WORKDIR /app
COPY group.mjs server.mjs gm.mjs campaign.mjs backup.mjs index.html ai-config.json ./
COPY saga ./saga
ENV NODE_ENV=production ROOM_HOST=0.0.0.0 ROOM_DB=/data/rooms.sqlite ROOM_SECURE_COOKIE=1
CMD ["node","server.mjs"]
