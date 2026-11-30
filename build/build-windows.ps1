<#
.SYNOPSIS
    Assistente Windows para o GlassPi OS:
    - Abre a previa interativa da interface + 6 jogos Arcade direto no navegador
    - Ou compila a imagem gravavel GlassPiOS-rpi3bplus.img via Docker ou WSL2 Ubuntu
#>
param(
    [ValidateSet("menu", "preview", "docker", "wsl")]
    [string]$Mode = "menu",
    [switch]$FastKernel
)

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$UiPath = Join-Path $RepoRoot "rootfs-overlay\opt\glasspi\ui\index.html"

function Open-Preview {
    Write-Host "Abrindo previa interativa do GlassPi OS (Desktop + Loja + 6 Jogos Arcade)..." -ForegroundColor Cyan
    Start-Process $UiPath
}

function Run-DockerBuild {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Error "Docker Desktop nao encontrado. Instale o Docker Desktop ou use o GitHub Actions (.github/workflows/build-img.yml) para gerar o .img na nuvem sem instalar nada!"
        return
    }
    $envFlag = if ($FastKernel) { "0" } else { "1" }
    docker build -t glasspi-builder -f (Join-Path $PSScriptRoot "Dockerfile") $RepoRoot
    docker run --rm --privileged -e "BUILD_CUSTOM_KERNEL=$envFlag" -v "${RepoRoot}:/src" glasspi-builder
}

function Run-WslBuild {
    if (-not (Get-Command wsl -ErrorAction SilentlyContinue)) {
        Write-Error "WSL nao encontrado. Instale com: wsl --install -d Ubuntu"
        return
    }
    $wslPath = ($RepoRoot -replace '\\', '/' -replace '^([A-Za-z]):', { '/mnt/' + $_.Groups[1].Value.ToLower() })
    $envFlag = if ($FastKernel) { "0" } else { "1" }
    Write-Host "Iniciando build dentro do WSL2 em $wslPath ..." -ForegroundColor Cyan
    wsl -e bash -c "cd '$wslPath' && sudo BUILD_CUSTOM_KERNEL=$envFlag ./build/build-img.sh"
}

if ($Mode -eq "preview") { Open-Preview; exit }
if ($Mode -eq "docker")  { Run-DockerBuild; exit }
if ($Mode -eq "wsl")     { Run-WslBuild; exit }

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "   GlassPi OS — Assistente Windows (RPi 3 B+)       " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "1) Abrir Previa Interativa no Navegador (Desktop + Loja + 6 Jogos Arcade)"
Write-Host "2) Compilar imagem .img via Docker Desktop (kernel customizado completo)"
Write-Host "3) Compilar imagem .img via WSL2 Ubuntu"
Write-Host "4) Dica: Build 100% na nuvem gratis (GitHub Actions)"
$choice = Read-Host "Escolha uma opcao (1-4)"

switch ($choice) {
    "1" { Open-Preview }
    "2" { Run-DockerBuild }
    "3" { Run-WslBuild }
    "4" {
        Write-Host "`nEnvie a pasta GlassPiOS para um repositorio no GitHub e execute a aba 'Actions -> Build GlassPi OS (.img)'." -ForegroundColor Green
        Write-Host "O GitHub gera e disponibiliza 'GlassPiOS-rpi3bplus.img.xz' pronto para gravar no microSD!" -ForegroundColor Green
    }
}
