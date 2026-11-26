#!/usr/bin/env bash
# =============================================================================
#  实践中心 · 运营数据管理平台 —— Linux / macOS 一键启动脚本
#  用法：bash start.sh [--reset] [--skip-build]
# =============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
PORT="${PORT:-3001}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USER:-pc_admin}"
CONF_DB_PASSWORD="$(BACKEND_DIR="$BACKEND" node -e "try{process.stdout.write(require(process.env.BACKEND_DIR + '/config').db.password)}catch(e){}" 2>/dev/null || true)"
DB_PASSWORD="${DB_PASSWORD:-${CONF_DB_PASSWORD:-change-me}}"
DB_NAME="${DB_NAME:-practice_center}"
RESET=0
SKIP_BUILD=0

for arg in "$@"; do
  case "$arg" in
    --reset) RESET=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    *) echo "未知参数：$arg（可用：--reset --skip-build）"; exit 1 ;;
  esac
done

log()  { printf '\n==> %s\n' "$1"; }
ok()   { printf '    [OK] %s\n' "$1"; }
warn() { printf '    [!] %s\n' "$1"; }

echo '============================================'
echo '  实践中心 · 运营数据管理平台  一键启动'
echo '============================================'

# ---------------------------------------------------------------- 1. 依赖检查
log '1/5 检查运行环境'
command -v node >/dev/null 2>&1 || { echo '未找到 Node.js，请先安装 Node 18+'; exit 1; }
NODE_BIN="$(command -v node)"
ok "Node.js $("$NODE_BIN" -v)"

if ! command -v mysql >/dev/null 2>&1; then
  echo '未找到 mysql 客户端，请安装 MySQL 8 客户端（mysql-client / mariadb-client）'
  exit 1
fi

# ---------------------------------------------------------------- 2. MySQL
log "2/5 检查 MySQL（$DB_HOST:$DB_PORT）"
if mysqladmin ping -h "$DB_HOST" -P "$DB_PORT" --silent >/dev/null 2>&1; then
  ok 'MySQL 已在运行'
else
  warn 'MySQL 未运行，尝试启动…'
  if command -v systemctl >/dev/null 2>&1; then
    sudo systemctl start mysql 2>/dev/null || sudo systemctl start mysqld 2>/dev/null || true
  elif command -v service >/dev/null 2>&1; then
    sudo service mysql start 2>/dev/null || sudo service mariadb start 2>/dev/null || true
  fi
  if ! mysqladmin ping -h "$DB_HOST" -P "$DB_PORT" --silent >/dev/null 2>&1; then
    echo "请手动启动 MySQL 后重试（例如：sudo systemctl start mysql）"
    exit 1
  fi
  ok 'MySQL 启动完成'
fi

# ---------------------------------------------------------------- 3. 数据库账号
log '3/5 检查数据库账号与表结构'
if MYSQL_PWD="$DB_PASSWORD" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -N -B \
    -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME';" >/dev/null 2>&1; then
  ok "数据库账号可用（$DB_USER）"
else
  warn "账号 $DB_USER 无法连接，尝试用 root 创建…"
  sudo mysql -e "CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
    CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD';
    ALTER USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
    ALTER USER '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD';
    GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
    GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
    FLUSH PRIVILEGES;"
  ok '数据库账号创建完成'
fi

TABLE_COUNT="$(MYSQL_PWD="$DB_PASSWORD" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -N -B \
  -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME';" 2>/dev/null || echo 0)"
TABLE_COUNT="${TABLE_COUNT:-0}"
ok "当前数据库共有 $TABLE_COUNT 张表"

# 结构自检：按“六张业务表是否齐全”判断（旧版 users/departments 等表不会被误判为已初始化）
( cd "$BACKEND" && [ -d node_modules ] || npm install --silent )
if [ "$RESET" = "1" ]; then
  log '4/5 重建六张业务表与演示数据（--reset）'
  ( cd "$BACKEND" && "$NODE_BIN" scripts/init.js )
else
  log '4/5 数据库结构自检（缺表自动补建）'
  ( cd "$BACKEND" && "$NODE_BIN" scripts/ensure-db.js )
fi
ok '数据库结构就绪'

# ---------------------------------------------------------------- 4. 前端构建
if [ "$SKIP_BUILD" = "1" ]; then
  warn '已跳过前端构建检查'
elif [ ! -f "$FRONTEND/dist/index.html" ]; then
  log '5/5 构建前端（首次较慢）'
  ( cd "$FRONTEND" && { [ -d node_modules ] || npm install --silent; } && npm run build )
  ok '前端构建完成'
else
  ok '前端 dist 已存在'
fi

# ---------------------------------------------------------------- 5. 启动后端
if (echo > "/dev/tcp/127.0.0.1/$PORT") >/dev/null 2>&1; then
  warn "端口 $PORT 已被占用，直接使用现有服务"
  echo "  如果页面仍提示旧错误，请先停止旧后端再重跑本脚本：kill \$(cat $ROOT/.run/backend.pid)"
else
  log "启动后端服务（端口 $PORT）"
  mkdir -p "$ROOT/.run"
  ( cd "$BACKEND" && PORT="$PORT" nohup "$NODE_BIN" server.js > "$ROOT/.run/backend.log" 2>&1 & echo $! > "$ROOT/.run/backend.pid" )
  for _ in $(seq 1 40); do
    if curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then break; fi
    sleep 0.5
  done
  ok '后端已启动'
fi

# 后端健康检查：确认六张业务表就绪
sleep 1
HEALTH="$(curl -s "http://127.0.0.1:$PORT/api/health" 2>/dev/null || true)"
if [ -n "$HEALTH" ]; then
  case "$HEALTH" in
    *'"schemaReady":true'*) ok '六张业务表校验通过，可以登录' ;;
    *'"schemaReady":false'*) warn "业务表未就绪：$HEALTH" ;;
    *) warn '当前运行的是旧版后端实例（无结构自检字段）；业务表已由本脚本初始化，刷新页面即可登录。' ;;
  esac
fi

echo ''
echo '============================================'
echo "  启动完成！访问地址：http://127.0.0.1:$PORT"
echo '  管理员：admin / admin123'
echo '  二级学院：****学院 / 123456（其余学院同名账号）'
echo "  停止服务：kill \$(cat $ROOT/.run/backend.pid)"
echo '============================================'
