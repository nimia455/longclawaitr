; Longclaw 1.3 — Real Windows Setup Wizard (NSIS 3 MUI2)
; Zero-admin user install (%LocalAppData%\Longclaw), full Desktop & Start Menu shortcuts,
; Windows Installed Apps uninstaller, and longclaw:// protocol registration.

Unicode True
!include "MUI2.nsh"

!ifndef LONGCLAW_URL
  !define LONGCLAW_URL "https://longclaw.vercel.app"
!endif

!ifndef OUT_EXE
  !define OUT_EXE "Longclaw-Setup-1.3.0.exe"
!endif

!define APP_NAME "Longclaw"
!define APP_DISPLAY "Longclaw 1.3"
!define APP_VERSION "1.3.0"
!define APP_PUBLISHER "Longclaw"
!define UNINSTALL_REG_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Longclaw"

Name "${APP_DISPLAY}"
OutFile "${OUT_EXE}"
InstallDir "$LOCALAPPDATA\Longclaw"
InstallDirRegKey HKCU "Software\Longclaw" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUnInstDetails show

VIProductVersion "1.3.0.0"
VIAddVersionKey "ProductName" "${APP_DISPLAY}"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "FileDescription" "${APP_DISPLAY} Setup"
VIAddVersionKey "FileVersion" "1.3.0.0"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright (c) ${APP_PUBLISHER}"

; Modern UI 2 Branding
!define MUI_ICON "longclaw.ico"
!define MUI_UNICON "longclaw.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Longclaw.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(LAUNCH_APP_TEXT)"

; Installer Pages
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

; Uninstaller Pages
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; Languages (auto-matches Turkish or English Windows)
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Turkish"

LangString LAUNCH_APP_TEXT ${LANG_ENGLISH} "Launch Longclaw 1.3 now"
LangString LAUNCH_APP_TEXT ${LANG_TURKISH} "Longclaw 1.3 uygulamasını şimdi başlat"

LangString SEC_CORE_NAME ${LANG_ENGLISH} "Longclaw 1.3 Desktop App (required)"
LangString SEC_CORE_NAME ${LANG_TURKISH} "Longclaw 1.3 Masaüstü Uygulaması (gerekli)"

LangString SEC_DESKTOP_NAME ${LANG_ENGLISH} "Desktop Shortcut"
LangString SEC_DESKTOP_NAME ${LANG_TURKISH} "Masaüstü Kısayolu"

LangString SEC_STARTMENU_NAME ${LANG_ENGLISH} "Start Menu Shortcuts"
LangString SEC_STARTMENU_NAME ${LANG_TURKISH} "Başlat Menüsü Kısayolları"

LangString SEC_PROTOCOL_NAME ${LANG_ENGLISH} "Register longclaw:// Deep Links"
LangString SEC_PROTOCOL_NAME ${LANG_TURKISH} "longclaw:// Bağlantı Protokolünü Kaydet"

LangString DESC_CORE ${LANG_ENGLISH} "Installs the native Longclaw.exe launcher, HiDPI icon, isolated profile config, and Windows Apps uninstaller."
LangString DESC_CORE ${LANG_TURKISH} "Yerel Longclaw.exe uygulamasını, simgesini, ayrı masaüstü profilini ve Windows kaldırıcısını kurar."

LangString DESC_DESKTOP ${LANG_ENGLISH} "Places a Longclaw shortcut on your Desktop."
LangString DESC_DESKTOP ${LANG_TURKISH} "Masaüstüne Longclaw kısayolu ekler."

LangString DESC_STARTMENU ${LANG_ENGLISH} "Creates Start Menu shortcuts for Longclaw, Voice Companion, UltraCode 1.1, and Uninstall."
LangString DESC_STARTMENU ${LANG_TURKISH} "Başlat Menüsüne Longclaw, Sesli Eşlikçi, UltraCode 1.1 ve Kaldır kısayollarını ekler."

LangString DESC_PROTOCOL ${LANG_ENGLISH} "Allows longclaw:// links to open directly inside Longclaw Desktop."
LangString DESC_PROTOCOL ${LANG_TURKISH} "longclaw:// bağlantılarının doğrudan Longclaw Masaüstü içinde açılmasını sağlar."

Section "$(SEC_CORE_NAME)" SecCore
  SectionIn RO
  SetOutPath "$INSTDIR"

  File "Longclaw.exe"
  File "longclaw.ico"

  ; Write configured live URL to config.txt
  FileOpen $0 "$INSTDIR\config.txt" w
  FileWrite $0 "${LONGCLAW_URL}"
  FileClose $0

  ; Write native Windows Uninstaller
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Store install directory & Windows Settings -> Apps -> Installed Apps entry
  WriteRegStr HKCU "Software\Longclaw" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "DisplayName" "${APP_DISPLAY}"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "DisplayIcon" "$INSTDIR\Longclaw.exe,0"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_REG_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_REG_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL_REG_KEY}" "EstimatedSize" 1024
SectionEnd

Section "$(SEC_DESKTOP_NAME)" SecDesktop
  SetOutPath "$INSTDIR"
  CreateShortcut "$DESKTOP\Longclaw.lnk" "$INSTDIR\Longclaw.exe" "" "$INSTDIR\longclaw.ico" 0 SW_SHOWNORMAL "" "Longclaw 1.3 AI Workspace"
SectionEnd

Section "$(SEC_STARTMENU_NAME)" SecStartMenu
  SetOutPath "$INSTDIR"
  CreateDirectory "$SMPROGRAMS\Longclaw"
  CreateShortcut "$SMPROGRAMS\Longclaw\Longclaw.lnk" "$INSTDIR\Longclaw.exe" "" "$INSTDIR\longclaw.ico" 0 SW_SHOWNORMAL "" "Longclaw 1.3 AI Workspace"
  CreateShortcut "$SMPROGRAMS\Longclaw\Voice Companion.lnk" "$INSTDIR\Longclaw.exe" "--voice" "$INSTDIR\longclaw.ico" 0 SW_SHOWNORMAL "" "Longclaw Voice Companion"
  CreateShortcut "$SMPROGRAMS\Longclaw\UltraCode 1.1.lnk" "$INSTDIR\Longclaw.exe" "--ultracode" "$INSTDIR\longclaw.ico" 0 SW_SHOWNORMAL "" "Longclaw UltraCode 1.1"
  CreateShortcut "$SMPROGRAMS\Longclaw\Uninstall Longclaw.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0
SectionEnd

Section "$(SEC_PROTOCOL_NAME)" SecProtocol
  WriteRegStr HKCU "Software\Classes\longclaw" "" "URL:Longclaw Protocol"
  WriteRegStr HKCU "Software\Classes\longclaw" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\longclaw\DefaultIcon" "" "$INSTDIR\Longclaw.exe,0"
  WriteRegStr HKCU "Software\Classes\longclaw\shell\open\command" "" '"$INSTDIR\Longclaw.exe" "%1"'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} $(DESC_CORE)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_DESKTOP)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} $(DESC_STARTMENU)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecProtocol} $(DESC_PROTOCOL)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  Delete "$DESKTOP\Longclaw.lnk"
  RMDir /r "$SMPROGRAMS\Longclaw"

  Delete "$INSTDIR\Longclaw.exe"
  Delete "$INSTDIR\longclaw.ico"
  Delete "$INSTDIR\config.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR\Profile"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINSTALL_REG_KEY}"
  DeleteRegKey HKCU "Software\Longclaw"
  DeleteRegKey HKCU "Software\Classes\longclaw"
SectionEnd
