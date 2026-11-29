#!/bin/sh
# Creates the PRIVATE recordings bucket (rule 16): no anonymous access, versioning off, objects reached only via
# short-lived signed URLs issued by core-api after an ownership check.
set -eu
mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
mc mb --ignore-existing local/interview-recordings
mc anonymous set none local/interview-recordings
mc anonymous get local/interview-recordings
