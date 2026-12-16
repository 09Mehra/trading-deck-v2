@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

rem --- find Python (py launcher first, then python) ---
set "PY="
where py >nul 2>nul && set "PY=py"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo.
  echo Python nahi mila. https://python.org se Python 3.10+ install karein
  echo aur install ke waqt "Add Python to PATH" tick karein.
  echo.
  pause
  exit /b 1
)

echo Python mil gaya: %PY%
echo Dependencies check ho rahi hain (pehli baar 1-2 minute lag sakte hain)...
%PY% -c "import flask, requests, pandas, yfinance" >nul 2>nul
if errorlevel 1 (
  %PY% -m pip install --disable-pip-version-check -r requirements.txt
  if errorlevel 1 (
    echo.
    echo Dependencies install nahi ho payi. Internet check karein ya manually chalayein:
    echo   %PY% -m pip install flask requests pandas yfinance
    echo.
    pause
    exit /b 1
  )
)

echo.
echo Dashboard start ho raha hai: http://127.0.0.1:5000
echo Band karne ke liye is window me Ctrl+C dabayein.
echo.
start "" cmd /c "timeout /t 4 >nul & start http://127.0.0.1:5000"
%PY% server.py

echo.
echo Server band ho gaya.
pause
