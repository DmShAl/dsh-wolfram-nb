@echo off
rem Snapshot the current task files into <task-dir>\_versions\<timestamp>\.
rem
rem Usage:
rem   tools\snapshot.cmd <task-dir>
rem   tools\snapshot.cmd <task-dir> --source report.md
rem   tools\snapshot.cmd <task-dir> --keep 5 --force
rem
rem An identical snapshot is skipped ("snapshot unchanged"); --force creates it anyway.
rem build-report.cmd calls the same snapshot automatically after a successful build;
rem use this wrapper to keep a version before editing code.wl/report.md.
setlocal EnableExtensions
set "TOOLS=%~dp0"

rem Node resolves from DSH_NODE, then PATH, then the usual install locations.
rem No machine-specific Program Files path is pinned: after a migration Node may live elsewhere.
set "NODE="
if defined DSH_NODE if exist "%DSH_NODE%" set "NODE=%DSH_NODE%"
if not defined NODE for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE set "NODE=%%I"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE (
  echo [snapshot] Node not found in DSH_NODE, PATH or standard install locations.
  echo Set DSH_NODE to an absolute node.exe path.
  exit /b 1
)
if not exist "%TOOLS%version-snapshot.mjs" (
  echo [snapshot] version-snapshot.mjs not found next to this script: %TOOLS%version-snapshot.mjs
  exit /b 1
)
if "%~1"=="" goto usage
if /I "%~1"=="--help" goto usage
if /I "%~1"=="-h" goto usage

"%NODE%" "%TOOLS%version-snapshot.mjs" %*
exit /b %errorlevel%

:usage
echo Usage: snapshot.cmd ^<task-dir^> [--source ^<name^>] [--keep N] [--force]
echo   Copies TASK.md, report.md/.tex, *.wl, report.pdf/.docx and _plots/
echo   into ^<task-dir^>\_versions\^<YYYY_MM_DD-HH_MM_SS^>\ (sortable, never overwritten).
echo   Identical content is skipped; --keep N keeps only the newest N snapshots (default 20).
exit /b 2
