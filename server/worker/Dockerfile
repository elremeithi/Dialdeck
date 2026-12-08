# DialDeck screenshot worker. Build from the repository root:
#   docker build -f server/worker/Dockerfile -t dialdeck-worker .
FROM node:22-alpine
WORKDIR /app
RUN echo '{"type":"module"}' > package.json
COPY extension/lib ./extension/lib
COPY server/worker/worker.mjs ./server/worker/worker.mjs
USER node
CMD ["node", "server/worker/worker.mjs"]
