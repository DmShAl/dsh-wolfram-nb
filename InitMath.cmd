@echo off
chcp 65001>nul
setlocal EnableExtensions
cd /d "%~dp0"

rem Resolve Node from the installed DSH runtime first; no system Node is required.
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
  echo [InitMath] Node not found in DSH runtime, DSH_NODE, PATH or standard locations.
  echo Set DSH_NODE to an absolute node.exe path.
  exit /b 1
)

rem Prepare a folder for Wolfram calculations: copies AGENTS.md, NOTES.md,
rem README.md, .gitignore and tools\ from workspace\, creates tasks\ + data\.
rem Usage: InitMath.cmd "D:\path\to\folder" [--force] [--language zh|en|ru]
rem With arguments it runs unattended (no pause), so scripts and DSH can call it;
rem without arguments it asks for the folder and waits, for a double-click.
if not "%~1"=="" goto run
echo usage: %~nx0 "D:\path\to\folder" [--force] [--language zh^|en^|ru]
echo.
set /p "TARGET=Folder: "
if not defined TARGET exit /b 2
"%NODE%" "%~dp0scaffold.js" "%TARGET%"
echo.
echo Exit code: %ERRORLEVEL%
pause
exit /b %ERRORLEVEL%
:run
"%NODE%" "%~dp0scaffold.js" %*
echo.
echo Exit code: %ERRORLEVEL%
exit /b %ERRORLEVEL%
