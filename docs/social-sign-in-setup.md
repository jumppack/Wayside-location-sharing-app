# Setting up Google and Facebook sign-in

The API already verifies Google and Facebook tokens, and its tests sign tokens with locally generated keys. To try social sign-in in the app you need your own client IDs, which only the account owner can create. Until then, the app's buttons explain that the provider isn't set up yet, and email sign-in works on its own.

Both are free for development.

## Google

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project (or reuse one) and set up the **OAuth consent screen**: External, in testing mode, with your Google account added as a test user.
2. Under **Credentials → Create credentials → OAuth client ID**, create three clients:
   - **iOS**: bundle ID `com.wayside.app`.
   - **Android**: package `com.wayside.app`, plus the SHA-1 of the debug keystore (`keytool -list -v -keystore apps/mobile/android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android`).
   - **Web application**: used as the `webClientId`, so Android returns an ID token.
3. Put the IDs where they're needed:
   - API (`apps/api/.env`): `GOOGLE_CLIENT_IDS=<ios-id>,<android-id>,<web-id>`
   - App (`apps/mobile/.env`): `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<ios-id>` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<web-id>`

## Facebook

1. In [Meta for Developers](https://developers.facebook.com/apps/), create an app of type **Consumer** and add the **Facebook Login** product. Leave the app in **development mode**: only people with a role on the app (you, plus any testers you add) can sign in, which is fine for a portfolio project.
2. Under **Settings → Basic**, copy the **App ID** and **App secret**. Under **Settings → Advanced**, copy the **Client token**. Add iOS (bundle ID `com.wayside.app`) and Android (package `com.wayside.app`, key hash of the debug keystore) platforms.
3. Put the values where they're needed:
   - API (`apps/api/.env`): `FACEBOOK_APP_ID=…` and `FACEBOOK_APP_SECRET=…` (never put the secret in the app)
   - App (`apps/mobile/.env`): `EXPO_PUBLIC_FACEBOOK_APP_ID=…` and `EXPO_PUBLIC_FACEBOOK_CLIENT_TOKEN=…`

## Then

Once the IDs exist, the app needs the two native SDKs, which can't be added before then because their config plugins require the IDs at build time:

- `@react-native-google-signin/google-signin`, with its config plugin (`iosUrlScheme` from the iOS client ID)
- `react-native-fbsdk-next`, with its config plugin (app ID, client token, display name "Wayside")

They get wired into the "Continue with Google" and "Continue with Facebook" buttons, followed by a native rebuild. The API endpoints (`POST /v1/auth/google`, `POST /v1/auth/facebook`) and the account-linking rules are already done and tested (DESIGN.md §10.2).

**How accounts are linked:** a Google sign-in whose email Google has verified links to an existing Wayside account with that email. Facebook emails are never used for linking, so a Facebook sign-in always creates or reuses its own account.
