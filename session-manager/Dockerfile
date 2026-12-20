# Build the readers with native/build.sh --all before building this image.
# Pass the exact Magpie image tag and digest used by your deployment.
ARG MAGPIE_IMAGE
FROM ${MAGPIE_IMAGE}

USER root
RUN apt-get update && apt-get install -y --no-install-recommends openssh-client

COPY package.json main.mjs host.hooks.mjs MAGPIE-LICENSE.txt /opt/magpie-session-manager/
COPY page/ /opt/magpie-session-manager/page/
COPY bin/ /opt/magpie-session-manager/bin/

# Preserve the official image's user, HOME, XDG paths and entrypoint.
USER nonroot
