# Longclaw Android App (Kotlin · SDK 35)

Native Android application for **Longclaw 1.3** (`app.longclaw.android`).

## Included Native Features
- **Edge-to-Edge Material 3 Shell** (`enableEdgeToEdge()`, Android 12+ Splash Screen API, automatic Light/Dark bar sync)
- **Native Home-Screen Launcher Shortcuts** (`New Chat`, `Voice Companion`, `UltraCode 1.1` via `res/xml/shortcuts.xml`)
- **Native Android Share Sheet Receiver** (`ACTION_SEND` text/plain directly into the Longclaw composer)
- **Voice Companion & Attachments** (Runtime `RECORD_AUDIO` permission handling + native Android file picker for image uploads)
- **Chrome Custom Tabs for OAuth** (Google & GitHub Sign-In open cleanly outside WebView)
- **Adaptive Material You Launcher Icon** (VectorDrawable interlocking Longclaw mark)
- **Native JS Bridge** (`window.LongclawAndroid` exposing haptics, version, and native Android share sheet)

## Build a Real APK in Android Studio
1. Open this `android-app` folder in **Android Studio** (Ladybug or newer).
2. Let Gradle sync automatically (Android SDK 35, JDK 17).
3. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or press **Run ▶** on a connected Android phone).
4. Optional: customize the backend URL in `gradle.properties` or via `-PLONGCLAW_APP_URL=https://your-domain.com`.

## Build via Command Line (macOS / Linux / CI)
```bash
gradle assembleDebug
# Output: app/build/outputs/apk/debug/app-debug.apk
```

For Google Play Store release bundles (`.aab`), set `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` and run:
```bash
gradle bundleRelease
# Output: app/build/outputs/bundle/release/app-release.aab
```
