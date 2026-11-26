#requires -Version 5.1
<#
.SYNOPSIS
  实践中心 · 运营数据管理平台 —— Windows 一键启动脚本

.DESCRIPTION
  1. 检查并启动便携版 MySQL 8（%LOCALAPPDATA%\practice-center-db）
  2. 确保数据库账号与六张业务表存在（首次自动执行 backend/scripts/init.js）
  3. 前端 dist 不存在时自动构建
  4. 启动后端（同时托管前端），并做健康检查

.PARAMETER Reset
  强制重建六张业务表并重新灌入演示数据（会清空现有业务数据！）

.PARAMETER SkipBuild
  跳过前端构建检查

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\start.ps1
  powershell -ExecutionPolicy Bypass -File .\start.ps1 -Reset
#>
[CmdletBinding()]
param(
  [switch]$Reset,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$Port = if ($env:PORT) { [int]$env:PORT } else { 3001 }
$DbName = if ($env:DB_NAME) { $env:DB_NAME } else { 'practice_center' }
$DbUser = if ($env:DB_USER) { $env:DB_USER } else { 'pc_admin' }
$env:MG_BACKEND = $Backend
$ConfPass = & node -e "try{process.stdout.write(require(process.env.MG_BACKEND + '/config').db.password)}catch(e){}" 2>$null
$DbPass = if ($env:DB_PASSWORD) { $env:DB_PASSWORD } elseif ($ConfPass) { $ConfPass } else { 'change-me' }
$DbHost = if ($env:DB_HOST) { $env:DB_HOST } else { '127.0.0.1' }
$DbPort = if ($env:DB_PORT) { [int]$env:DB_PORT } else { 3306 }

$DbRoot = Join-Path $env:LOCALAPPDATA 'practice-center-db'
$MysqlHome = Join-Path $DbRoot 'mysql\mysql-8.0.28-winx64'
$Mysqld = Join-Path $MysqlHome 'bin\mysqld.exe'
$Mysql = Join-Path $MysqlHome 'bin\mysql.exe'
$MyIni = Join-Path $DbRoot 'my.ini'

function Write-Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Write-Ok($text) { Write-Host "    [OK] $text" -ForegroundColor Green }
function Write-Warn2($text) { Write-Host "    [!] $text" -ForegroundColor Yellow }

function Resolve-Node {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $fallback = 'C:\Users\moss\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
  if (Test-Path $fallback) { return $fallback }
  throw '未找到 Node.js，请先安装 Node 18+ 或将其加入 PATH。'
}

function Test-TcpPort([string]$TargetHost, [int]$Port, [int]$TimeoutMs = 800) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $async = $client.BeginConnect($TargetHost, $Port, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne($TimeoutMs)) { $client.Close(); return $false }
    $client.EndConnect($async)
    $client.Close()
    return $true
  } catch {
    return $false
  }
}

function Wait-Port([string]$TargetHost, [int]$Port, [int]$Seconds = 40) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-TcpPort $TargetHost $Port) { return $true }
    Start-Sleep -Milliseconds 600
  }
  return $false
}

$Node = Resolve-Node
Write-Host '============================================' -ForegroundColor DarkCyan
Write-Host '  实践中心 · 运营数据管理平台  一键启动' -ForegroundColor White
Write-Host '============================================' -ForegroundColor DarkCyan

# ---------------------------------------------------------------- 1. MySQL
Write-Step "1/4 检查 MySQL（$DbHost`:$DbPort）"
if (Test-TcpPort $DbHost $DbPort) {
  Write-Ok 'MySQL 已在运行'
} else {
  if (-not (Test-Path $Mysqld)) {
    throw "MySQL 未运行，且未找到便携版 MySQL：$Mysqld`n请先安装 MySQL 8 或设置 DB_HOST/DB_PORT 指向可用实例。"
  }
  if (-not (Test-Path $MyIni)) { throw "缺少配置文件：$MyIni" }
  Write-Host '    正在启动便携版 MySQL（后台）…'
  Start-Process -FilePath $Mysqld -ArgumentList "--defaults-file=$MyIni" -WindowStyle Hidden -WorkingDirectory $MysqlHome | Out-Null
  if (-not (Wait-Port $DbHost $DbPort 40)) { throw "MySQL 启动超时，请查看日志：$DbRoot\logs\mysqld.err" }
  Write-Ok 'MySQL 启动完成'
}

# ---------------------------------------------------------------- 2. 数据库账号 / 表结构
Write-Step '2/4 检查数据库账号与表结构'
$initScript = Join-Path $Backend 'scripts\init.js'
$tableCount = $null
if (Test-Path $Mysql) {
  $env:MYSQL_PWD = $DbPass
  try {
    $countText = & $Mysql -h $DbHost -P $DbPort -u $DbUser --default-character-set=utf8mb4 -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DbName';" 2>$null
    if ($LASTEXITCODE -eq 0 -and $countText) { $tableCount = [int]($countText | Select-Object -First 1) }
  } catch { $tableCount = $null } finally { Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue }
}

if ($tableCount -eq $null) {
  Write-Warn2 "无法使用 $DbUser 连接数据库，尝试用 root 创建账号…"
  if (-not (Test-Path $Mysql)) { throw "找不到 mysql 客户端：$Mysql，请手动创建账号（见 README 二、快速开始）。" }
  $sql = @"
CREATE DATABASE IF NOT EXISTS ``$DbName`` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DbUser'@'localhost' IDENTIFIED WITH mysql_native_password BY '$DbPass';
CREATE USER IF NOT EXISTS '$DbUser'@'127.0.0.1' IDENTIFIED WITH mysql_native_password BY '$DbPass';
ALTER USER '$DbUser'@'localhost' IDENTIFIED WITH mysql_native_password BY '$DbPass';
ALTER USER '$DbUser'@'127.0.0.1' IDENTIFIED WITH mysql_native_password BY '$DbPass';
GRANT ALL PRIVILEGES ON ``$DbName``.* TO '$DbUser'@'localhost';
GRANT ALL PRIVILEGES ON ``$DbName``.* TO '$DbUser'@'127.0.0.1';
FLUSH PRIVILEGES;
"@
  $sqlFile = Join-Path $env:TEMP 'practice-center-db-account.sql'
  [System.IO.File]::WriteAllText($sqlFile, $sql, (New-Object System.Text.UTF8Encoding($false)))
  & $Mysql -h $DbHost -P $DbPort -u root --skip-password --default-character-set=utf8mb4 -e "source $($sqlFile.Replace('\', '/'))" 2>$null
  Remove-Item $sqlFile -ErrorAction SilentlyContinue
  if ($LASTEXITCODE -ne 0) {
    throw "创建数据库账号失败。请手动执行 README「快速开始 / Linux」中的 CREATE USER 语句，或提供 root 权限。"
  }
  Write-Ok '数据库账号创建完成'
  $tableCount = 0
}

# 结构自检：按“六张业务表是否齐全”判断（旧版 users 等残留表不会被误判为已初始化）
Push-Location $Backend
try {
  if ($Reset) {
    Write-Warn2 '已指定 -Reset：将重建六张业务表并重新灌入演示数据'
    & $Node 'scripts\init.js'
  } else {
    & $Node 'scripts\ensure-db.js'
  }
  if ($LASTEXITCODE -ne 0) { throw '数据库结构自检失败，请查看 backend/logs 或手动执行 node scripts\init.js' }
} finally { Pop-Location }
Write-Ok '数据库结构就绪（六张业务表）'

# ---------------------------------------------------------------- 3. 前端构建
Write-Step '3/4 检查前端构建产物'
$distIndex = Join-Path $Frontend 'dist\index.html'
if ($SkipBuild) {
  Write-Warn2 '已跳过前端构建检查'
} elseif (-not (Test-Path $distIndex)) {
  if (-not (Test-Path (Join-Path $Frontend 'node_modules\vite\bin\vite.js'))) {
    throw '前端依赖未安装：请在 frontend 目录执行 npm install（或 pnpm install）。'
  }
  Write-Host '    正在构建前端（首次较慢）…'
  Push-Location $Frontend
  try {
    & $Node 'node_modules\vite\bin\vite.js' build
    if ($LASTEXITCODE -ne 0) { throw '前端构建失败' }
  } finally { Pop-Location }
  Write-Ok '前端构建完成'
} else {
  Write-Ok '前端 dist 已存在'
}

# ---------------------------------------------------------------- 4. 启动后端
Write-Step "4/4 启动后端服务（端口 $Port）"
if (Test-TcpPort '127.0.0.1' $Port) {
  Write-Warn2 "端口 $Port 已被占用，尝试直接访问现有服务…"
} else {
  $logFile = Join-Path $env:TEMP 'practice-center-backend.log'
  $serverPath = Join-Path $Backend 'server.js'
  Start-Process -FilePath $Node -ArgumentList "`"$serverPath`"" -WorkingDirectory $Backend -WindowStyle Hidden -RedirectStandardOutput $logFile -RedirectStandardError "$logFile.err" | Out-Null
  if (-not (Wait-Port '127.0.0.1' $Port 30)) {
    throw "后端启动超时，请查看日志：$logFile / $logFile.err"
  }
}

try {
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 5
  Write-Ok "后端健康检查通过（$($health.data.service)）"
} catch {
  Write-Warn2 '健康检查失败，请查看后端日志'
}

Write-Host ''
Write-Host '============================================' -ForegroundColor DarkCyan
Write-Host "  启动完成！访问地址：http://127.0.0.1:$Port" -ForegroundColor White
Write-Host '  管理员：admin / admin123' -ForegroundColor Gray
Write-Host '  二级学院：****学院 / 123456（其余学院同名账号）' -ForegroundColor Gray
Write-Host '  停止服务：Get-NetTCPConnection -LocalPort ' -NoNewline -ForegroundColor Gray
Write-Host "$Port" -NoNewline -ForegroundColor Yellow
Write-Host ' -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }' -ForegroundColor Gray
Write-Host '============================================' -ForegroundColor DarkCyan
