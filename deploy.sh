#!/bin/bash
# deploy.sh - Script de deploy automático para VPS
# Uso: bash deploy.sh

set -e

echo "========================================="
echo "  DEPLOY SENDASOFT ERP - $(date)"
echo "========================================="

echo ""
echo "[1/5] Pulling latest changes from git..."
git pull origin main || git pull origin master

echo ""
echo "[2/5] Stopping all services..."
docker-compose down

echo ""
echo "[3/5] Building all services..."
docker-compose build --no-cache

echo ""
echo "[4/5] Starting all services..."
docker-compose up -d

echo ""
echo "[5/5] Waiting and checking..."
sleep 10
docker-compose ps

echo ""
echo "========================================="
echo "  DEPLOY COMPLETADO"
echo "========================================="
echo "Verificá: docker-compose logs -f api"
echo "Abrí: https://sendasoft.ar"
