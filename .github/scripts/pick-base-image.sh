#!/usr/bin/env bash
# Print a reference to an official Docker image that this server can use now.
#
#   bash pick-base-image.sh node:22-alpine
#
# Docker Hub is sometimes unreachable from the production server, so this falls
# back to public mirrors of the same official images, then to a copy already on
# the server. Progress goes to stderr; stdout is only the reference.
# Needs SUDO_PASSWORD, like the rest of the deploy.
set -u
IMAGE="$1"

as_root() { echo "$SUDO_PASSWORD" | sudo -S "$@"; }

CANDIDATES=(
  "docker.io/library/$IMAGE"
  "public.ecr.aws/docker/library/$IMAGE"
  "mirror.gcr.io/library/$IMAGE"
)

for REF in "${CANDIDATES[@]}"; do
  echo "Pulling $REF" >&2
  if as_root timeout 180 docker pull "$REF" >&2; then
    echo "$REF"
    exit 0
  fi
done

for REF in "${CANDIDATES[@]}"; do
  if as_root docker image inspect "$REF" >/dev/null 2>&1; then
    echo "No registry reachable; using the copy of $REF on this server" >&2
    echo "$REF"
    exit 0
  fi
done

echo "Could not get $IMAGE from Docker Hub or its mirrors, and there is no copy on this server" >&2
exit 1
