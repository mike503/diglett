# All node tooling lives in the image; nothing is installed on the host.
# Base images are pinned by digest. To update: pull the tag, copy the new digest.
#   build:  podman build -t localhost/diglett docker/
#   test:   podman build --target test docker/

FROM docker.io/library/node:24-alpine@sha256:315dfd2667ee8871f17e3ff68ceb3712a85c42f50356853103d1d341e7b5fb70 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: no dependency gets to run install-time code in the build
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM deps AS test
COPY src ./src
COPY test ./test
RUN node --test

FROM docker.io/library/node:24-alpine@sha256:315dfd2667ee8871f17e3ff68ceb3712a85c42f50356853103d1d341e7b5fb70 AS runtime
ARG VERSION=dev
ENV NODE_ENV=production DIGLETT_VERSION=$VERSION
LABEL org.opencontainers.image.source=https://github.com/mike503/diglett \
      org.opencontainers.image.licenses=MIT
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY entrypoint.sh /usr/local/bin/docker-entrypoint.sh
# COPY keeps the host's file modes (and owner root); make the result readable by the unprivileged
# runtime user no matter how restrictive the checkout is.
RUN chmod -R a+rX,go-w /app/src /app/package.json \
 && chmod 755 /usr/local/bin/docker-entrypoint.sh
USER node
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "src/index.js"]
