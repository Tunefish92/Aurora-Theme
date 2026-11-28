# The fake Unraid server of plugin/test/unraid-sim with Community Applications and the Modern
# App Store plugin installed, for apps_layout.sh. Build context: webgui/ (unraid/webgui, branch
# 7.3), ca/ and mas/ (the two plugins' emhttp directories), entry.sh.
FROM node:26-bookworm-slim AS node
FROM php:8.3-cli-bookworm
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends curl procps ca-certificates >/dev/null && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY webgui /src/webgui
COPY ca /src/ca
COPY mas /src/mas
COPY entry.sh /entry.sh
ENTRYPOINT ["/bin/bash", "/entry.sh"]
