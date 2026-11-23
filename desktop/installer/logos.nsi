Unicode True

!include "MUI2.nsh"

!define APP_NAME "Logos"
!define APP_VERSION "1.0.0"
!define APP_PUBLISHER "Logos"
!define APP_EXE "LogosDesktop.exe"
!define SERVER_EXE "LogosServer.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Logos"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\..\dist\Logos-Setup-${APP_VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Logos"
InstallDirRegKey HKCU "Software\Logos" "InstallDir"
RequestExecutionLevel user

; 安装包及卸载程序均使用项目图标
Icon "logos.ico"
UninstallIcon "logos.ico"
!define MUI_ICON "logos.ico"
!define MUI_UNICON "logos.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "wizard.bmp"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "立即启动 ${APP_NAME}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"

Section "!${APP_NAME} 主程序与本地服务端 (必选)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  File "..\..\dist\${APP_EXE}"
  File "..\..\dist\${SERVER_EXE}"
  File "logos.ico"

  ; 打包内置科学绘图引擎 Typst (若存在)
  SetOutPath "$INSTDIR\tools\bin"
  File /nonfatal "..\..\tools\bin\typst.exe"

  ; 打包开源 OCR/公式转换 Python Worker 脚本
  SetOutPath "$INSTDIR\worker"
  File "..\..\worker\requirements.txt"
  File "..\..\worker\omml_to_latex.py"
  File "..\..\worker\doc_converter.py"
  File "..\..\worker\diagram_worker.py"
  File "..\..\worker\worker_app.py"
  File "..\..\worker\setup_worker.ps1"

  SetOutPath "$INSTDIR"
  WriteRegStr HKCU "Software\Logos" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\logos.ico"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "添加桌面快捷方式图标" SecDesktop
  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\logos.ico" 0
SectionEnd

Section "添加开始菜单快捷方式图标" SecStartMenu
  SetOutPath "$INSTDIR"
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\logos.ico" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\启动本地服务端.lnk" "$INSTDIR\${SERVER_EXE}" '--base-dir "$INSTDIR"' "$INSTDIR\logos.ico" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\卸载 ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\logos.ico" 0
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "安装 Logos 桌面客户端、高并发 Go 本地服务端、控制工程/力学/D2/Typst 绘图内核与文档转换器。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "在 Windows 桌面创建「Logos」快捷方式图标（可取消勾选）。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} "在 Windows 开始菜单创建「Logos」程序组及快捷方式图标（可取消勾选）。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"

  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\${SERVER_EXE}"
  Delete "$INSTDIR\logos.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR\tools"
  RMDir /r "$INSTDIR\worker"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\Logos"
SectionEnd
