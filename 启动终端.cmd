@echo off
cd /d "%~dp0"
if not exist node_modules (
  call pnpm install --frozen-lockfile
  if errorlevel 1 exit /b 1
)
call pnpm dev -- --open
