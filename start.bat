@echo off
cd /d "%~dp0"
rem install again only when the list of libraries changes
fc /b requirements.txt .venv\installed.txt >nul 2>nul && goto :run
echo Setting up QuantumLab. The first time downloads about 350 MB.
set HASUV=
where uv >nul 2>nul && set HASUV=1
rem keep an environment that already has the right Python: a running server may be using it
.venv\Scripts\python -c "import sys; sys.exit(sys.version_info[:2] != (3, 12))" >nul 2>nul && goto :install
if defined HASUV (uv venv --clear --python 3.12 .venv || goto :fail) else (py -3.12 -m venv --clear .venv || goto :fail)
:install
if defined HASUV (uv pip sync --python .venv\Scripts\python.exe requirements.txt || goto :fail) else (.venv\Scripts\python -m pip install -r requirements.txt || goto :fail)
copy /y requirements.txt .venv\installed.txt >nul
:run
.venv\Scripts\python api.py %* || .venv\Scripts\python server.py %*
goto :eof
:fail
echo Setup failed. Python 3.12 is needed: install it from python.org, or install uv.
pause
