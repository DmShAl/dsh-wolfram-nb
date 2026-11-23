@echo off
setlocal EnableExtensions
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem Resolve the DSH runtime. A DSH installed from the .exe has its own Node,
rem pnpm and dsh.cmd; no system Node/npm is required.
rem
rem Overrides (all absolute paths):
rem   DSH_RUNTIME       <install>\resources\runtime
rem   DSH_NODE          node.exe
rem   DSH_PNPM          pnpm.cjs
rem   DSH_CLI           dsh.cmd
rem
rem When DSH_RUNTIME is not set, it is derived from DSH_NODE_EXECUTABLE or
rem DSH_INSTALL_DIR (both are exported by DSH), then from the usual desktop
rem location C:\Tools\DSH\resources\runtime.
rem ---------------------------------------------------------------------------
set "DSH_RUNTIME="
if defined DSH_RUNTIME if exist "%DSH_RUNTIME%\cli\bin\dsh.cmd" goto runtime_ready
if defined DSH_NODE_EXECUTABLE for %%I in ("%DSH_NODE_EXECUTABLE%") do if exist "%%~dpIresources\runtime\cli\bin\dsh.cmd" set "DSH_RUNTIME=%%~dpIresources\runtime"
if not defined DSH_RUNTIME if defined DSH_INSTALL_DIR for %%I in ("%DSH_INSTALL_DIR%\..\..\..\..\..") do if exist "%%~fI\runtime\cli\bin\dsh.cmd" set "DSH_RUNTIME=%%~fI\runtime"
if not defined DSH_RUNTIME if exist "C:\Tools\DSH\resources\runtime\cli\bin\dsh.cmd" set "DSH_RUNTIME=C:\Tools\DSH\resources\runtime"
:runtime_ready

if not defined DSH_CLI if defined DSH_RUNTIME set "DSH_CLI=%DSH_RUNTIME%\cli\bin\dsh.cmd"
if not defined DSH_CLI set "DSH_CLI=C:\Tools\DSH\resources\runtime\cli\bin\dsh.cmd"
if not defined DSH_PROFILE set "DSH_PROFILE=desktop"

set "DO_INSTALL="
if /I "%~1"=="install" set "DO_INSTALL=1"
if /I "%~1"=="--install" set "DO_INSTALL=1"
if not "%~1"=="" if not defined DO_INSTALL goto usage
rem Optional second argument overrides the target CLI without editing this file:
rem   build-tgz.bat install "D:\Portable\DeepSeekHarness\runtime\cli\bin\dsh.cmd"
if defined DO_INSTALL if not "%~2"=="" set "DSH_CLI=%~2"

call :build
if errorlevel 1 exit /b 1

if not defined DO_INSTALL (
  echo.
  echo [build-tgz] done: %TGZ%
  echo [build-tgz] install with: %~nx0 install
  exit /b 0
)

if not exist "%DSH_CLI%" (
  echo [build-tgz] DSH CLI not found: "%DSH_CLI%"
  echo [build-tgz] edit DSH_CLI at the top of this file, or set it in the environment.
  exit /b 1
)

rem pnpm wants a file: spec with forward slashes.
set "TGZ_FWD=%TGZ:\=/%"
echo.
if defined DSH_HOME (
  echo [build-tgz] DSH_HOME: %DSH_HOME%
) else (
  echo [build-tgz] DSH_HOME is not set; the CLI uses its default home.
)
echo [build-tgz] installing into profile "%DSH_PROFILE%":
echo   "%DSH_CLI%" plugin --profile "%DSH_PROFILE%" add "file:%TGZ_FWD%"
rem Remove first: a rebuilt tarball with the same version otherwise stays at the
rem files pnpm already has for that version, and the profile keeps running stale code.
call "%DSH_CLI%" plugin --profile "%DSH_PROFILE%" remove %PKGNAME% >nul 2>nul
call "%DSH_CLI%" plugin --profile "%DSH_PROFILE%" add "file:%TGZ_FWD%"
if errorlevel 1 (
  echo.
  echo [build-tgz] install failed.
  exit /b 1
)

echo.
echo [build-tgz] installed. Restart DSH completely to load the new build.
exit /b 0

:build
set "NODE="
if defined DSH_NODE if exist "%DSH_NODE%" set "NODE=%DSH_NODE%"
if not defined NODE if defined DSH_RUNTIME if exist "%DSH_RUNTIME%\primary-runtime\dependencies\node\bin\node.exe" set "NODE=%DSH_RUNTIME%\primary-runtime\dependencies\node\bin\node.exe"
if not defined NODE for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE set "NODE=%%I"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE (
  echo [build-tgz] node not found in DSH_NODE, DSH runtime, PATH or standard install locations.
  exit /b 1
)

set "PNPM="
if defined DSH_PNPM if exist "%DSH_PNPM%" set "PNPM=%DSH_PNPM%"
if not defined PNPM if defined DSH_RUNTIME if exist "%DSH_RUNTIME%\primary-runtime\dependencies\pnpm\bin\pnpm.cjs" set "PNPM=%DSH_RUNTIME%\primary-runtime\dependencies\pnpm\bin\pnpm.cjs"
if not defined PNPM where npm.cmd >nul 2>nul
if not defined PNPM if errorlevel 1 (
  echo [build-tgz] neither DSH pnpm.cjs nor npm.cmd was found.
  exit /b 1
)

set "VERSION="
set "TMPV=%TEMP%\dsh-wolfram-version-%RANDOM%.txt"
"%NODE%" -p "require('./package.json').version" > "%TMPV%" 2>nul
if not errorlevel 1 set /p VERSION=<"%TMPV%"
del /q "%TMPV%" >nul 2>nul
if not defined VERSION (
  echo [build-tgz] cannot read the version from package.json.
  exit /b 1
)

set "PKGNAME="
set "TMPN=%TEMP%\dsh-wolfram-name-%RANDOM%.txt"
"%NODE%" -p "require('./package.json').name.replace('@','').replace('/','-')" > "%TMPN%" 2>nul
if not errorlevel 1 set /p PKGNAME=<"%TMPN%"
del /q "%TMPN%" >nul 2>nul
if not defined PKGNAME (
  echo [build-tgz] cannot read the package name from package.json.
  exit /b 1
)

del /q *.tgz >nul 2>nul
rem A package.json written by PowerShell's Set-Content starts with a UTF-8 BOM;
rem dsh then rejects the packed plugin ("Unexpected token 'BOM'"). Fail here instead.
"%NODE%" "%~dp0scripts\check-package.js"
if errorlevel 1 (
  echo [build-tgz] package.json is not clean UTF-8 JSON.
  exit /b 1
)
echo [build-tgz] packing %PKGNAME% %VERSION%
if defined PNPM (
  "%NODE%" "%PNPM%" pack
) else (
  call npm pack
)
if errorlevel 1 (
  echo [build-tgz] pack failed.
  exit /b 1
)

set "TGZ=%CD%\%PKGNAME%-%VERSION%.tgz"
if not exist "%TGZ%" (
  set "TGZ2="
  for /f "delims=" %%f in ('dir /b /o-d *.tgz 2^>nul') do if not defined TGZ2 set "TGZ2=%CD%\%%f"
  if not defined TGZ2 (
    echo [build-tgz] npm pack did not create a .tgz.
    exit /b 1
  )
  set "TGZ=%TGZ2%"
)
exit /b 0

:usage
echo usage: %~nx0 [install [dsh.cmd]]
echo   no argument  build dsh-wolfram-nb-^<version^>.tgz
echo   install      build, then install it through the target DSH CLI
echo   dsh.cmd      optional DSH CLI to install into (overrides DSH_CLI above)
exit /b 2
