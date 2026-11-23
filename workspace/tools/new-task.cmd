@echo off
rem Create a task skeleton using the Node that ships with DSH.
rem Falls back to system Node only when the DSH runtime is unavailable.
setlocal EnableExtensions
set "TOOLS=%~dp0"

set "NODE="
if defined DSH_NODE if exist "%DSH_NODE%" set "NODE=%DSH_NODE%"
if not defined NODE if defined DSH_RUNTIME if exist "%DSH_RUNTIME%\primary-runtime\dependencies\node\bin\node.exe" set "NODE=%DSH_RUNTIME%\primary-runtime\dependencies\node\bin\node.exe"
if not defined NODE if defined DSH_NODE_EXECUTABLE for %%I in ("%DSH_NODE_EXECUTABLE%") do if exist "%%~dpIresources\runtime\primary-runtime\dependencies\node\bin\node.exe" set "NODE=%%~dpIresources\runtime\primary-runtime\dependencies\node\bin\node.exe"
if not defined NODE if defined DSH_INSTALL_DIR for %%I in ("%DSH_INSTALL_DIR%\..\..\..\..\..") do if exist "%%~fI\runtime\primary-runtime\dependencies\node\bin\node.exe" set "NODE=%%~fI\runtime\primary-runtime\dependencies\node\bin\node.exe"
if not defined NODE for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE set "NODE=%%I"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE (
  echo [new-task] Node not found in DSH runtime, DSH_NODE, PATH or standard locations.
  echo Set DSH_NODE to an absolute node.exe path.
  exit /b 1
)

"%NODE%" "%TOOLS%new-task.mjs" %*
exit /b %errorlevel%
