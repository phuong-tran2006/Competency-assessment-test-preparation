#!/bin/sh
set -eu
psql --username "$POSTGRES_USER" --dbname postgres --set=ON_ERROR_STOP=1 --set=app_password="$APP_DATABASE_PASSWORD" <<'SQL'
CREATE USER vact WITH PASSWORD :'app_password';
CREATE DATABASE vact OWNER vact;
SQL
