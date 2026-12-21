@echo off
setlocal
where py.exe >nul 2>nul
if not errorlevel 1 (
    py -3 -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>nul
    if not errorlevel 1 goto use_py
)
where python.exe >nul 2>nul
if not errorlevel 1 (
    python -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>nul
    if not errorlevel 1 goto use_python
)
echo Install Python 3.9 or newer, then run this file again.
pause
exit /b 1

:use_py
py -3 "%~dp0prototype-editor.py" %*
goto done

:use_python
python "%~dp0prototype-editor.py" %*

:done
set "result=%errorlevel%"
if not "%result%"=="0" if "%~1"=="" pause
exit /b %result%
