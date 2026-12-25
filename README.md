# Cubelume Arena

An offline Android game about collecting, evolving, building and battling original voxel creatures. Every creature is generated in `app/src/main/assets/creatures.js`.

- Test: `node tests/rules.cjs && node tests/smoke-test.cjs`
- Build: `./gradlew bundleRelease` with a JDK 17 or newer and Android SDK 36
- Signing: put `storeFile`, `alias` and `password` in `~/.cubelume-signing/signing.properties`. Never commit it.
- Release: merging a pull request into `main` tests, signs and uploads a new version when the repository variable `PLAY_RELEASE` is `on`. `PLAY_TRACK` (default `internal`) and `PLAY_STATUS` (default `draft`) choose where it goes.
- Release secrets: `CUBELUME_KEYSTORE_BASE64`, `CUBELUME_KEY_PASSWORD` and `PLAY_SERVICE_ACCOUNT_JSON`.

The bundled Barlow Condensed font uses the SIL Open Font License in `app/src/main/assets/FONT-LICENSE.txt`.
