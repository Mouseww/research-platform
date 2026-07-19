#!/bin/bash
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
    CREATE DATABASE research_platform;
    CREATE USER research WITH ENCRYPTED PASSWORD 'research_secure_password_2024';
    GRANT ALL PRIVILEGES ON DATABASE research_platform TO research;

    CREATE DATABASE nextcloud;
    CREATE USER nextcloud WITH ENCRYPTED PASSWORD 'nextcloud_password_2024';
    GRANT ALL PRIVILEGES ON DATABASE nextcloud TO nextcloud;
EOSQL

echo "✅ 数据库初始化完成"
