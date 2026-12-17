Unicode True

!include "MUI2.nsh"

!define APP_NAME "Logos"
!define APP_VERSION "1.9.3"
!define APP_PUBLISHER "Logos"
!define APP_EXE "LogosDesktop.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Logos"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\..\dist\Logos-v${APP_VERSION}-Setup.exe"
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

!macro CHECK_AND_STOP_RUNNING_APP FN_PREFIX LABEL_PREFIX ACTION_LABEL
Function ${FN_PREFIX}onInit
  nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH 2>nul | findstr /I "${APP_EXE}"'
  Pop $0
  Pop $1
  StrCmp $0 "0" 0 lbl_${LABEL_PREFIX}_done
    MessageBox MB_YESNO|MB_ICONEXCLAMATION "检测到「${APP_NAME}」客户端（含系统托盘后台进程）正在运行，若不关闭将导致文件被占用而无法${ACTION_LABEL}。$\r$\n$\r$\n是否立即自动关闭运行中的程序以解除文件占用并继续${ACTION_LABEL}？" /SD IDYES IDYES lbl_${LABEL_PREFIX}_kill
      Abort
  lbl_${LABEL_PREFIX}_kill:
    nsExec::ExecToStack 'taskkill /F /T /IM "${APP_EXE}"'
    Pop $0
    Pop $1
    Sleep 700
    nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH 2>nul | findstr /I "${APP_EXE}"'
    Pop $2
    Pop $3
    StrCmp $2 "0" 0 lbl_${LABEL_PREFIX}_done
      nsExec::ExecToStack 'taskkill /F /T /IM "${APP_EXE}"'
      Pop $2
      Pop $3
      Sleep 800
      nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH 2>nul | findstr /I "${APP_EXE}"'
      Pop $2
      Pop $3
      StrCmp $2 "0" 0 lbl_${LABEL_PREFIX}_done
        MessageBox MB_OK|MB_ICONSTOP "未能彻底关闭正在运行的「${APP_NAME}」，请先在系统托盘右键退出程序后再重新${ACTION_LABEL}。"
        Abort
  lbl_${LABEL_PREFIX}_done:
FunctionEnd
!macroend

!insertmacro CHECK_AND_STOP_RUNNING_APP "." "inst" "安装"
!insertmacro CHECK_AND_STOP_RUNNING_APP "un." "uninst" "卸载"

Section "!${APP_NAME} 桌面客户端 (必选)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  File "..\..\dist\${APP_EXE}"
  File "logos.ico"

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
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\卸载 ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\logos.ico" 0
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "安装 Logos 桌面客户端（含本地知识库存储、AI 助手与共享工具台）。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "在 Windows 桌面创建「Logos」快捷方式图标（可取消勾选）。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} "在 Windows 开始菜单创建「Logos」程序组及快捷方式图标（可取消勾选）。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"

  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\logos.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\Logos"
SectionEnd
