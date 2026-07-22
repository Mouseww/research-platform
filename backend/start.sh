#!/bin/bash
set -a
source .env
set +a
exec ./target/release/research-platform-backend
