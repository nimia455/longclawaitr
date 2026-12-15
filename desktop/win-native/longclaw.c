#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN

#include <windows.h>
#include <shellapi.h>
#include <wchar.h>

static int file_exists_w(const wchar_t *path) {
  DWORD attr = GetFileAttributesW(path);
  return (attr != INVALID_FILE_ATTRIBUTES) && !(attr & FILE_ATTRIBUTE_DIRECTORY);
}

static void read_base_url(const wchar_t *exeDir, wchar_t *outUrl, size_t outCap) {
  wcscpy_s(outUrl, outCap, L"https://longclaw.vercel.app");

  wchar_t cfgPath[MAX_PATH];
  _snwprintf_s(cfgPath, MAX_PATH, _TRUNCATE, L"%ls\\config.txt", exeDir);

  HANDLE hFile = CreateFileW(
      cfgPath, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
  if (hFile == INVALID_HANDLE_VALUE) {
    return;
  }

  char raw[1024];
  DWORD bytesRead = 0;
  BOOL ok = ReadFile(hFile, raw, (DWORD)(sizeof(raw) - 1), &bytesRead, NULL);
  CloseHandle(hFile);
  if (!ok || bytesRead < 8) {
    return;
  }
  raw[bytesRead] = '\0';

  // Trim whitespace and CR/LF
  char *start = raw;
  while (*start == ' ' || *start == '\t' || *start == '\r' || *start == '\n') start++;
  size_t len = strlen(start);
  while (len > 0 && (start[len - 1] == ' ' || start[len - 1] == '\t' ||
                     start[len - 1] == '\r' || start[len - 1] == '\n' ||
                     start[len - 1] == '/')) {
    start[--len] = '\0';
  }

  if (strncmp(start, "https://", 8) != 0 && strncmp(start, "http://", 7) != 0) {
    return;
  }

  wchar_t decoded[512];
  int n = MultiByteToWideChar(CP_UTF8, 0, start, -1, decoded, 512);
  if (n > 8) {
    wcscpy_s(outUrl, outCap, decoded);
  }
}

static int find_chromium_browser(wchar_t *outPath, size_t outCap) {
  const wchar_t *candidates[] = {
      L"%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe",
      L"%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe",
      L"%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe",
      L"%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe",
      L"%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe",
      L"%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
      L"%LocalAppData%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  };
  const size_t count = sizeof(candidates) / sizeof(candidates[0]);
  for (size_t i = 0; i < count; i++) {
    wchar_t expanded[MAX_PATH];
    DWORD n = ExpandEnvironmentStringsW(candidates[i], expanded, MAX_PATH);
    if (n > 0 && n < MAX_PATH && file_exists_w(expanded)) {
      wcscpy_s(outPath, outCap, expanded);
      return 1;
    }
  }
  return 0;
}

static int contains_icase(const wchar_t *haystack, const wchar_t *needle) {
  if (!haystack || !needle || !*needle) return 0;
  size_t nlen = wcslen(needle);
  for (const wchar_t *p = haystack; *p; p++) {
    if (_wcsnicmp(p, needle, nlen) == 0) return 1;
  }
  return 0;
}

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPWSTR lpCmdLine, int nCmdShow) {
  (void)hInstance;
  (void)hPrevInstance;
  (void)nCmdShow;

  wchar_t exePath[MAX_PATH];
  DWORD pathLen = GetModuleFileNameW(NULL, exePath, MAX_PATH);
  if (pathLen == 0 || pathLen >= MAX_PATH) {
    wcscpy_s(exePath, MAX_PATH, L".");
  }
  wchar_t *lastSlash = wcsrchr(exePath, L'\\');
  if (lastSlash) *lastSlash = L'\0';

  wchar_t baseUrl[512];
  read_base_url(exePath, baseUrl, 512);

  const wchar_t *suffix = L"/app?source=pc_setup_exe";
  if (lpCmdLine && *lpCmdLine) {
    if (contains_icase(lpCmdLine, L"voice")) {
      suffix = L"/app?action=voice&source=pc_setup_exe";
    } else if (contains_icase(lpCmdLine, L"ultracode")) {
      suffix = L"/app?action=ultracode&source=pc_setup_exe";
    } else if (contains_icase(lpCmdLine, L"new")) {
      suffix = L"/app?action=new&source=pc_setup_exe";
    }
  }

  wchar_t targetUrl[1024];
  _snwprintf_s(targetUrl, 1024, _TRUNCATE, L"%ls%ls", baseUrl, suffix);

  wchar_t browserPath[MAX_PATH];
  if (find_chromium_browser(browserPath, MAX_PATH)) {
    wchar_t dataRoot[MAX_PATH];
    wchar_t profileDir[MAX_PATH];
    DWORD n = ExpandEnvironmentStringsW(L"%LocalAppData%\\Longclaw", dataRoot, MAX_PATH);
    if (n > 0 && n < MAX_PATH) {
      CreateDirectoryW(dataRoot, NULL);
      _snwprintf_s(profileDir, MAX_PATH, _TRUNCATE, L"%ls\\Profile", dataRoot);
      CreateDirectoryW(profileDir, NULL);
    } else {
      _snwprintf_s(profileDir, MAX_PATH, _TRUNCATE, L"%ls\\Profile", exePath);
      CreateDirectoryW(profileDir, NULL);
    }

    wchar_t cmdBuf[2048];
    _snwprintf_s(
        cmdBuf,
        2048,
        _TRUNCATE,
        L"\"%ls\" --app=\"%ls\" --user-data-dir=\"%ls\" --no-first-run --no-default-browser-check",
        browserPath,
        targetUrl,
        profileDir);

    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    ZeroMemory(&pi, sizeof(pi));
    si.cb = sizeof(si);

    if (CreateProcessW(browserPath, cmdBuf, NULL, NULL, FALSE, 0, NULL, exePath, &si, &pi)) {
      CloseHandle(pi.hProcess);
      CloseHandle(pi.hThread);
      return 0;
    }
  }

  ShellExecuteW(NULL, L"open", targetUrl, NULL, NULL, SW_SHOWNORMAL);
  return 0;
}
