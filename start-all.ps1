<#
.SYNOPSIS
  Script para iniciar todo el ecosistema Servillantas (Microservicios + API Gateway + Frontend) en Windows.
#>

param(
    [switch]$Wait
)

$root = $PSScriptRoot
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "     INICIANDO ECOSISTEMA SERVILLANTAS SYSTEM" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. ConfiguraciÃ³n de JAVA_HOME para Java 21
# Usa el JDK 21 descargado por el IDE en la carpeta del usuario actual si existe;
# si no, se respeta el JAVA_HOME ya configurado en el equipo.
$jdkUsuario = Join-Path $env:USERPROFILE ".jdks\ms-21.0.11"
if (Test-Path $jdkUsuario) {
    $env:JAVA_HOME = $jdkUsuario
}
if ($env:JAVA_HOME) {
    $env:Path = "$env:JAVA_HOME\bin;" + $env:Path
    Write-Host "[OK] Usando JAVA_HOME: $env:JAVA_HOME" -ForegroundColor Green
} else {
    Write-Host "[WARN] JAVA_HOME no establecido; se usara el 'java' del PATH." -ForegroundColor Yellow
}

# 2. Directorios de datos y logs
$dataDir = Join-Path $root "data"
$logsDir = Join-Path $root "logs"
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }
if (-not (Test-Path $logsDir)) { New-Item -ItemType Directory -Path $logsDir | Out-Null }

# 2.1 Carga de variables de entorno desde .env
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | Where-Object { $_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$' } | ForEach-Object {
        $name = $matches[1]
        $val = $matches[2].Trim()
        [System.Environment]::SetEnvironmentVariable($name, $val, [System.EnvironmentVariableTarget]::Process)
    }
    Write-Host "[OK] Variables cargadas desde .env (PostgreSQL Supabase)" -ForegroundColor Green
}
else {
    Write-Host "[ERROR] No se encontro el archivo .env con las credenciales (DB_URL, DB_USER, DB_PASSWORD, GEMINI_API_KEY)." -ForegroundColor Red
    exit 1
}
foreach ($requerida in @("DB_URL", "DB_USER", "DB_PASSWORD")) {
    if (-not [System.Environment]::GetEnvironmentVariable($requerida)) {
        Write-Host "[ERROR] Falta la variable $requerida en el archivo .env" -ForegroundColor Red
        exit 1
    }
}

# Las credenciales de la base de datos se toman del archivo .env (cargado arriba); los procesos hijos las heredan.
$dbEnv = ""

$services = @(
    @{ Name = "ms-productos"; Port = 8082; Delay = 10 },
    @{ Name = "ms-autenticacion-usuarios"; Port = 8081; Delay = 3 },
    @{ Name = "ms-inventario"; Port = 8083; Delay = 3 },
    @{ Name = "ms-compras"; Port = 8084; Delay = 3 },
    @{ Name = "ms-ventas"; Port = 8085; Delay = 3 },
    @{ Name = "ms-servicios"; Port = 8086; Delay = 3 },
    @{ Name = "ms-alertas-notificaciones"; Port = 8087; Delay = 3 },
    @{ Name = "ms-reportes"; Port = 8088; Delay = 3 },
    @{ Name = "ms-asistente-ia"; Port = 8089; Delay = 3 },
    @{ Name = "ms-api-gateway"; Port = 8080; Delay = 4 }
)

Write-Host "`n>>> Iniciando Microservicios en segundo plano..." -ForegroundColor Yellow

foreach ($svc in $services) {
    $svcPath = Join-Path $root $svc.Name
    $logPath = Join-Path $logsDir "$($svc.Name).log"
    Write-Host "Iniciando $($svc.Name) (Puerto: $($svc.Port))..." -NoNewline
    
    $mvnCmd = if (Test-Path (Join-Path $svcPath "mvnw.cmd")) { "mvnw.cmd" } else { "mvn" }
    
    Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c $($dbEnv)cd /d `"$svcPath`" && $mvnCmd spring-boot:run -Dspring-boot.run.jvmArguments=-Xmx160m > `"$logPath`" 2>&1" `
        -WindowStyle Hidden
    
    Write-Host " [INICIADO]" -ForegroundColor Green
    Start-Sleep -Seconds $svc.Delay
}

Write-Host "`n>>> Iniciando Frontend Angular (Puerto 4200)..." -ForegroundColor Yellow
$frontPath = Join-Path $root "frontend"
Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c cd /d `"$frontPath`" && (if not exist node_modules call npm install) && npm start > `"$logsDir\frontend.log`" 2>&1" `
    -WindowStyle Hidden

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host "  Todos los servicios estan arrancando en segundo plano." -ForegroundColor Green
Write-Host "  - Frontend:    http://localhost:4200" -ForegroundColor White
Write-Host "  - API Gateway: http://localhost:8080" -ForegroundColor White
Write-Host "  - Credenciales demo:" -ForegroundColor White
Write-Host "      admin@servillantas.pe    / admin123  (PROPIETARIO)" -ForegroundColor Yellow
Write-Host "      operador@servillantas.pe / operador123 (PERSONAL)" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Para detener todos los servicios ejecuta: .\stop-all.ps1" -ForegroundColor Gray

if ($Wait) {
    Write-Host "`n[DAEMON] Ecosistema Servillantas activo en segundo plano..." -ForegroundColor Cyan
    while ($true) {
        Start-Sleep -Seconds 15
    }
}

