# Build the readers with native/build.sh --all before building this image.
# Pass the exact Magpie image tag and digest used by your deployment.
ARG MAGPIE_IMAGE=ghcr.io/yetone/magpie:0.1.6749@sha256:5495d12bde4dbaac337c65308ad7e123aced316c7e865a943e6d5bf19b1d520c
FROM ${MAGPIE_IMAGE}

USER root
RUN --mount=type=cache,target=/var/lib/apt/lists,sharing=locked apt-get update && apt-get install -y --no-install-recommends openssh-client

COPY package.json main.mjs host.hooks.mjs MAGPIE-LICENSE.txt /opt/magpie-session-manager/
COPY page/ /opt/magpie-session-manager/page/
COPY bin/ /opt/magpie-session-manager/bin/

# Preserve the official image's user, HOME, XDG paths and entrypoint.
USER nonroot
