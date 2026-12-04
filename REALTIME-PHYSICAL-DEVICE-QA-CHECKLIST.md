# REALTIME — Physical Android Device QA Checklist

- **Status:** **NOT TESTED** (`adb` and Android emulator are not installed on this host)

## Manual Verification Steps on Physical Android Phone
1. Download and install the `.apk` from the latest EAS `preview` build URL.
2. Launch **REALTIME** -> Register Account A (or Sign In with an existing Web account).
3. Force-close and reopen the app -> verify `expo-secure-store` keeps the user logged in.
4. Search for Account B -> open 1:1 chat -> send text from Android -> verify instant delivery on `https://realtime-web-flax.vercel.app`.
5. Send text from Web -> verify instant delivery and ✓✓ read receipt on Android.
6. Test **Status** tab (post 24h status, tap to view), **Calls** tab, **+ Group** creation, long-press **Reply / React / Edit / Delete**, Dark/Light mode toggle, and **Log Out**.
