@echo off
cd /d "%~dp0"
echo ===== INSTALL ===== > verif-log.txt
call npx expo install expo-document-picker expo-audio expo-file-system >> verif-log.txt 2>&1
echo ===== TSC ===== >> verif-log.txt
call npx tsc --noEmit >> verif-log.txt 2>&1
echo TSC EXIT %ERRORLEVEL% >> verif-log.txt
echo ===== LINT ===== >> verif-log.txt
call npx expo lint >> verif-log.txt 2>&1
echo LINT EXIT %ERRORLEVEL% >> verif-log.txt
echo ===== FIN ===== >> verif-log.txt
echo Termine. Resultat dans verif-log.txt
pause
