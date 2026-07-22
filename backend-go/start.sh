#!/bin/bash

# Load environment from parent .env (Docker uses this)
if [ -f ../.env ]; then
    set -a
    source ../.env
    set +a
fi

# Override with local .env
if [ -f .env ]; then
    set -a
    source .env
    set +a
fi

# Replace 'postgres' hostname with 'localhost' for host-based access
export DATABASE_URL=$(echo "$DATABASE_URL" | sed 's/@postgres:/@localhost:/')

# Start server
exec ./bin/server
