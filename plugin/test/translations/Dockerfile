# The fake Unraid server of plugin/test/unraid-sim set to a made-up language, for
# translations.sh. Build context: webgui/ (unraid/webgui, branch 7.3) and entry.sh.
FROM node:26-bookworm-slim AS node
FROM php:8.3-cli-bookworm
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends curl procps ca-certificates >/dev/null && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY webgui /src/webgui
COPY entry.sh /entry.sh
ENTRYPOINT ["/bin/bash", "/entry.sh"]
