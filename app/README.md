# pin.go App (Expo + React Native)

App mobile do pin.go em React Native com Expo Router, TypeScript estrito, Gluestack UI + NativeWind, TanStack Query, i18next (pt-BR e en, seguindo o idioma do sistema), MMKV e SecureStore.

## Como rodar localmente

```bash
cd app
cp .env.example .env
npm install
npx expo start
```

## Qualidade e testes

```bash
cd app
npx tsc --noEmit
npx eslint .
npx jest
```
