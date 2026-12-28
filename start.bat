@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  python -m venv .venv || goto :fail
  .venv\Scripts\python -m pip install -r requirements.txt || goto :fail
)
.venv\Scripts\python server.py %*
goto :eof
:fail
echo Setup failed. Python 3.10 or newer is needed.
pause
