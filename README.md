# Recycle-Go

Recycle-Go is a smart recycling mobile app that connects **Contributors** and **Collectors**. Supabase Realtime keeps both roles up to date as pickup orders change.

- **Contributors** can scan recyclables or enter items manually, request a pickup, and track the collector on a map.
- **Collectors** can accept requests, plan a route across multiple pickups, navigate between stops on the map, and verify collected weights.

Both roles can ask **EcoBot**, the AI waste assistant, how to sort materials. Collectors can also ask EcoBot to reorder pickup stops for a faster or greener route.

### App screenshots

#### Android emulator

| Contributor home | Collector impact dashboard |
| :---: | :---: |
| <img src="docs/screenshots/contributor-home.png" width="240" alt="Contributor dashboard with recycling points, CO₂ savings, weight recycled, and pickup options" /> | <img src="docs/screenshots/collector-impact.png" width="240" alt="Collector dashboard showing CO₂ emissions avoided, total weight recycled, and verified pickups with eco-points" /> |

#### Recycle-Go iNVENTX poster

These previews show an earlier version of the app.

| Contributor scan result | EcoBot | Collector pickup map |
| :---: | :---: | :---: |
| <img src="docs/screenshots/contributor-scan.png" width="180" alt="Plastic bottle scan showing estimated CO₂ savings, points, and an Add to cart button" /> | <img src="docs/screenshots/ecobot.png" width="180" alt="EcoBot explaining how to request a collection" /> | <img src="docs/screenshots/collector-map.png" width="180" alt="Collector map with a pickup route, Standard and Green modes, and an Accept button" /> |

[View the archived app demo (GIF, 51 MB)](https://github.com/ionicbond12203/Recycle-Go/blob/5dd00ef78585e22781a5d4a410ca27fa52d22dbc/assets/images/demo.gif?raw=true). The recording shows an earlier version of Recycle-Go.

### How pickups work

- **Scanning and rewards.** Scan results show the material, estimated points, and estimated CO₂ savings. Contributors can track their total points, progress toward the next level, and CO₂ savings in their profile.
- **Multi-stop routing.** Standard mode prioritizes shorter road distances. Green mode scores routes using distance, travel time, and uphill elevation gain. The [route planner](src/lib/algorithms.ts) checks every stop order for up to eight pickups. For larger routes, it picks the lowest-cost next stop at each step, then uses 2-opt to look for improvements.
- **Live tracking.** Contributors can follow the assigned collector’s location during a pickup. When the pickup is marked complete, the app clears the tracking state and returns the contributor to the home screen.

## Tech stack

| Area | Technologies |
| --- | --- |
| Mobile | Expo SDK 58, React Native 0.88.2, React 19.3.0, TypeScript 6.0 |
| Navigation | Expo Router 58.1 for file-based screen navigation |
| Backend | Supabase Auth, PostgreSQL, and Realtime |
| Maps and routing | `react-native-maps`, Google Maps, Directions, Distance Matrix, and Elevation APIs |
| AI | Google Gemini for EcoBot and image classification, with Google Cloud Vision as the scanner fallback |

## Local setup

### 1. Install dependencies

If you haven't cloned the repository yet, run these commands first.

```sh
git clone https://github.com/ionicbond12203/Recycle-Go.git
cd Recycle-Go
```

From the repository root, use Node.js and npm. The test scripts require a Node.js version that supports `--experimental-strip-types`.

```sh
npm install
```

### 2. Configure Supabase

For a **new Supabase project**, run [schema_setup.sql](schema_setup.sql) once in the Supabase SQL Editor. Then run the [collector pickup migration](supabase/migrations/20261212112002_collector_pickups.sql) as a single transaction. Skip initialization if you already have a configured project.

### 3. Configure the environment

Copy [.env.example](.env.example) to `.env` in the repository root and replace the placeholders. Keep `.env` out of Git.

| Variable | Used for |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Connecting the app to your Supabase project |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | Android map configuration, routing requests, and the Cloud Vision fallback |
| `EXPO_PUBLIC_GEMINI_API_KEY` | EcoBot and image classification |

**Billable Google requests are disabled by default.** To test Google routing, AI chat, or image scanning, review the session limits and route stop limit in `.env.example`, then set `EXPO_PUBLIC_ENABLE_BILLABLE_GOOGLE_APIS=true` in `.env`. These requests can incur charges.

### 4. Run on an Android device

With the Android SDK installed and USB debugging enabled on your connected device, build and run locally. Select your device when prompted.

```sh
npx expo run:android --device
```

## Testing

```sh
npm run typecheck
npm run lint
npm test
```

`npm test` runs the offline unit tests for Google API cost controls, routing policy, collector workflows and translations, material classification, contributor assistant actions, and profile identity.

## Project structure

```text
src/
  app/           Expo Router screens, including (tabs)/ for collectors,
                 contributor.tsx, authentication, onboarding, and admin/
  components/    Shared UI, EcoBot, role-specific views, maps, and onboarding
  constants/     Assets, colors, navigation settings, and game mechanics
  contexts/      Authentication, language, and theme providers
  domain/        Contributor assistant logic, collector rules, and distance calculations
  hooks/         Collector and contributor workflows and shared chat behavior
  i18n/          Translations
  lib/           Supabase client, routing, Google API guards, Gemini, and Vision
  services/      Collector jobs, location, realtime updates, and transactions
  types/         Shared and role-specific TypeScript types
assets/          App images and icons
supabase/
  migrations/    Database changes for collector pickups
tests/           TypeScript unit tests
app.json         Base Expo configuration
app.config.ts    Expo plugins and Android Google Maps key
schema_setup.sql Initial Supabase schema
```

## Research and citation

If you use Recycle-Go in your research or project, please cite our work:

> Teo, K. F., & Ang, E. M. (2026, December 1–3). *Routing Integration for Recyclable Handlers*. The 6th International Conference on Intelligent Cybernetics Technology & Applications (ICICyTA 2026), Denpasar, Bali, Indonesia. (Proceedings pending in IEEE Xplore)

## License

[MIT](LICENSE)
