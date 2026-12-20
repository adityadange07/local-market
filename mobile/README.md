# Local Shop OS customer app

Expo Router and React Native TypeScript app, Android-first. The app has a Nagpur marketplace home, Explore tab, customer OTP sign-in, an account screen, and refresh-token rotation through Expo SecureStore on Android.

## Run

```sh
npm install
cp .env.example .env
npm start
```

The Android emulator reaches a host backend at `http://10.0.2.2:8082` by default. Set `EXPO_PUBLIC_API_BASE_URL` to `http://<computer-lan-ip>:8082` when using a physical Android phone. The backend must be reachable from the device; loopback-only local credential login is for the web browser and does not apply to a phone.

## Structure

```text
src/app/         Expo Router screens and navigation
src/api/         typed API contracts and fetch client
src/constants/   design tokens
src/features/    customer auth, discovery, shop, cart, orders, profile (next tickets)
```

The Android client stores refresh tokens in Expo SecureStore and keeps access tokens in memory. Keep authorization on the backend. See [API design](../docs/architecture/API_DESIGN.md) and [MVP scope](../docs/product/MVP_SCOPE.md).
