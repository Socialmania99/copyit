# Copyit for Android

Same Copyit UI as the Chrome extension and Windows app (`../windows/app`), wrapped in a native Android shell.
The shell adds what a phone needs: floating bubble, screen capture, recording, live streaming, share-to-save.

## Layout
- `web/` : Android-only web files laid on top of `../windows/app` (bridge, phone CSS, Capture Studio, privacy panel)
- `scripts/sync-web.js` : builds `app/src/main/assets/www` (runs automatically before every Gradle build)
- `app/src/main/java/app/copyit/android` : Kotlin (Store, Bridge, CaptureService, Recorder, FloatingService, ...)
- `store/` : Google Play images (icon, feature graphic, phone / 7" / 10" screenshots)

## Build
Needs JDK 17, Node 18+, Android SDK 36.
```
cd android
./gradlew assembleDebug      # APK for testing: app/build/outputs/apk/debug
./gradlew bundleRelease      # AAB for Google Play (needs keystore.properties, see below)
```
`keystore.properties` (never commit):
```
storeFile=release.jks
storePassword=...
keyAlias=...
keyPassword=...
```
CI: `.github/workflows/android.yml` builds both. Add secrets ANDROID_KEYSTORE_B64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD for a signed bundle.

## Status
Written without access to the Android SDK, so the first Gradle build is the first compile. Expect to fix a few compile errors.
Verify on a real phone: system-audio capture, region recording (GlCrop), camera bubble, RTMP streaming (RootEncoder 2.5.5 API).
