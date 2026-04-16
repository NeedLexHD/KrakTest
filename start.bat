@echo off
title KrakenBot Pro - Terminal de Trading
color 0A
echo.
echo  ===================================================
echo    KRAKENBOT PRO - SYSTEME DE TRADING AUTOMATISE
echo  ===================================================
echo.

echo  [1/5] Arret des processus existants (Node / tsx)...
taskkill /f /im node.exe  >nul 2>&1
taskkill /f /im tsx.exe   >nul 2>&1
timeout /t 1 /nobreak >nul
echo   OK - Processus arretes

echo.
echo  [2/5] Nettoyage du cache Vite + TypeScript...
if exist "node_modules\.vite" (
    rmdir /s /q "node_modules\.vite"
    echo   OK - Cache Vite supprime
) else (
    echo   OK - Pas de cache Vite a supprimer
)
if exist ".vite" (
    rmdir /s /q ".vite"
)
if exist "tsconfig.tsbuildinfo" (
    del /q "tsconfig.tsbuildinfo" >nul 2>&1
    echo   OK - Cache TypeScript supprime
)

echo.
echo  [3/5] Liberation du port 5173...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
echo   OK - Port 5173 libre

echo.
echo  [4/5] Verification des dependances...
call npm install --silent
if %errorlevel% neq 0 (
    color 0C
    echo  [ERREUR] npm install a echoue.
    pause
    exit /b 1
)
echo   OK - Dependances a jour

echo.
echo  [5/5] Demarrage du serveur (cache force-refresh)...
echo.
echo  ===================================================
echo   URL  : http://localhost:5173
echo   TIPS : Ctrl+Shift+R dans le navigateur pour vider
echo          le cache navigateur si les MaJ n'apparaissent pas.
echo   Pour arreter : Ctrl+C dans cette fenetre
echo  ===================================================
echo.

timeout /t 3 /nobreak >nul
start "" "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" --new-window "http://localhost:5173"

call npm run dev

echo.
echo  Le serveur s'est arrete.
pause
