# Guia de Chaves, Credenciais e Publicação — pin.go

Passo a passo de onde gerar cada chave de produção e onde configurar no **Backend (`.env` / servidor)** e no **App (`EAS Secrets`)**.

> **Regra de ouro:** nunca faça commit do arquivo `.env` nem de arquivos `.p8` / `.json` de conta de serviço no Git. Use as variáveis de ambiente do provedor de hospedagem (Railway, Render, Fly.io, Cloud Run) e `eas env:create` no Expo.

---

## 1. Segredos internos do Backend (gerados localmente)

Rode no PowerShell para gerar 3 chaves aleatórias fortes:

```powershell
python -c "import secrets; print('JWT_SECRET_KEY=' + secrets.token_urlsafe(48)); print('ANALYTICS_HASH_SALT=' + secrets.token_urlsafe(32)); print('ADMIN_API_KEY=' + secrets.token_urlsafe(32))"
```

Cole o resultado no `.env` do backend em produção:
- `JWT_SECRET_KEY` — assinatura dos access tokens JWT.
- `ANALYTICS_HASH_SALT` — salt para hash anônimo de métricas (sem PII).
- `ADMIN_API_KEY` — protege `GET /v1/admin/metrics` e `PUT /v1/admin/flags/{key}` via header `X-Admin-Key`.

---

## 2. Apple Developer & App Store Connect (iOS)

**Pré-requisito:** conta no [Apple Developer Program](https://developer.apple.com/programs/) (US\$ 99/ano).

1. **Identifier (Bundle ID) e App Group:**
   - Acesse **Certificates, Identifiers & Profiles → Identifiers → + → App IDs → App**.
   - Bundle ID: `app.pingo.mobile` (igual ao `app/app.json`).
   - Marque as capabilities: **Sign in with Apple**, **Push Notifications** e **App Groups**.
   - Em **Identifiers → + → App Groups**, crie `group.app.pingo.mobile` (usado pelo WidgetKit em `app/plugins/withPingoWidgets.js`) e vincule ao App ID principal e ao App ID da extensão de widget (`app.pingo.mobile.widget`).
2. **Sign in with Apple (`APPLE_CLIENT_ID`):**
   - Para login nativo iOS, o `aud` do token é o próprio Bundle ID:
     ```env
     APPLE_CLIENT_ID=app.pingo.mobile
     ```
3. **Push Notifications (APNs):**
   - O **EAS Build** gera e gerencia automaticamente a chave APNs (`.p8`) quando você rodar `eas credentials`. Se preferir manual: **Keys → + → Apple Push Notifications service (APNs)** e baixe o `.p8` (guarde o *Key ID* e *Team ID*).
4. **Assinaturas Premium no App Store Connect:**
   - Em **App Store Connect → Meus Apps → + → Novo App** (`app.pingo.mobile`).
   - Em **Assinaturas**, crie o grupo `pin.go Premium` e 2 produtos:
     - `pingo_premium_annual` (Anual — sugestão R\$ 99,90/ano com 7 dias de teste grátis)
     - `pingo_premium_monthly` (Mensal — sugestão R\$ 12,90/mês)
   - Preencha **App Privacy** e links das páginas jurídicas (`https://seu-dominio/privacy.html` e `https://seu-dominio/terms.html`).

---

## 3. Google Cloud, Firebase e Google Play Console (Android)

**Pré-requisito:** conta no [Google Play Console](https://play.google.com/console) (US\$ 25 taxa única).

1. **Google Sign-In (`GOOGLE_CLIENT_ID`):**
   - Acesse [Google Cloud Console](https://console.cloud.google.com/) → crie o projeto `pingo-prod`.
   - Em **APIs e Serviços → Tela de permissão OAuth**, configure como *Externo* (nome `pin.go`, links de privacidade e termos).
   - Em **Credenciais → Criar credenciais → ID do cliente OAuth**:
     - Crie um **Aplicativo Web** → copie o **Client ID** (`...apps.googleusercontent.com`) e coloque no backend:
       ```env
       GOOGLE_CLIENT_ID=seu-web-client-id.apps.googleusercontent.com
       ```
     - Crie também um cliente **Android** (package `app.pingo.mobile` + SHA-1 do keystore do EAS, obtido via `eas credentials`) e um **iOS** (bundle `app.pingo.mobile`) para o SDK nativo do app.
2. **Push Notifications Android (Firebase / FCM v1):**
   - Acesse [Firebase Console](https://console.firebase.google.com/) → vincule ao projeto `pingo-prod` → adicione app Android `app.pingo.mobile`.
   - Baixe o `google-services.json` (referenciado no `app.json` quando ativar `expo-notifications`).
   - Em **Configurações do Projeto → Contas de serviço → Gerar nova chave privada** → envie esse JSON no Expo (`eas credentials` → Android → Push Notifications FCM v1).
3. **Assinaturas e Conta de Serviço no Google Play Console:**
   - Crie o app `pin.go` (`app.pingo.mobile`).
   - Em **Monetizar → Assinaturas**, crie `pingo_premium_annual` e `pingo_premium_monthly`.
   - Em **Segurança dos dados (Data Safety)**, informe a URL pública de exclusão de conta (`https://seu-dominio/delete-account.html`) — obrigatória pelo Google Play.
   - Para envio automático via `eas submit`, crie uma Service Account no Google Cloud, baixe o JSON e conceda permissão de *Release* em **Google Play Console → Usuários e permissões**.

---

## 4. Expo & Push Token (`EXPO_ACCESS_TOKEN`)

1. Crie uma conta em [expo.dev](https://expo.dev/) e instale o CLI:
   ```powershell
   npm install -g eas-cli
   eas login
   cd app
   eas init
   ```
2. Gere o token do servidor de Push em **expo.dev → Account Settings → Access Tokens → Create Token** (nome `pingo-backend-push`):
   ```env
   EXPO_ACCESS_TOKEN=seu-token-expo
   ```
3. Configure as variáveis públicas do app no EAS:
   ```powershell
   eas env:create --name EXPO_PUBLIC_API_URL --value "https://api.seu-dominio.com" --environment production
   eas env:create --name EXPO_PUBLIC_PRIVACY_URL --value "https://seu-dominio.com/privacy.html" --environment production
   eas env:create --name EXPO_PUBLIC_TERMS_URL --value "https://seu-dominio.com/terms.html" --environment production
   ```

---

## 5. Pagamentos (RevenueCat — recomendado para Apple + Google)

1. Crie uma conta em [app.revenuecat.com](https://app.revenuecat.com/) (grátis até US\$ 2.500 MTR).
2. Crie o projeto `pin.go`, conecte sua conta do **App Store Connect** (In-App Purchase Key `.p8`) e do **Google Play Console** (Service Account JSON).
3. Cadastre o Entitlement `premium` e vincule os produtos `pingo_premium_annual` e `pingo_premium_monthly`.
4. Copie a **Secret API Key** (backend) e as **Public SDK Keys** (iOS/Android no app):
   ```env
   REVENUECAT_API_KEY=sk_...
   ```
5. Em **Project Settings → Integrations → Webhooks**, cadastre:
   - URL: `https://api.seu-dominio.com/v1/webhooks/apple` (ou `/v1/webhooks/google`)
   - Authorization Header: gere um segredo forte e salve em `REVENUECAT_WEBHOOK_SECRET`.

---

## 6. E-mail Transacional (Resend — verificação de conta `RF-01`)

1. Crie uma conta em [resend.com](https://resend.com/) (grátis até 3.000 e-mails/mês).
2. Em **Domains → Add Domain**, adicione seu domínio (ex.: `pingo.app`) e configure os registros DNS (SPF/DKIM).
3. Em **API Keys → Create API Key** (permissão *Sending access*):
   ```env
   RESEND_API_KEY=re_...
   ```

---

## 7. Observabilidade sem PII (PostHog e Sentry)

1. **PostHog** ([us.posthog.com](https://us.posthog.com/)):
   - Crie o projeto `pin.go` → **Project Settings → Project API Key** (`phc_...`).
   - Preencha `POSTHOG_API_KEY` (backend) e `EXPO_PUBLIC_POSTHOG_API_KEY` (app).
   - Host: `https://us.i.posthog.com` (ou `https://eu.i.posthog.com` se escolher região EU).
2. **Sentry** ([sentry.io](https://sentry.io/)):
   - Crie 2 projetos: `pingo-backend` (Python/FastAPI) e `pingo-app` (React Native).
   - Em **Settings → Projects → Client Keys (DSN)**, copie cada DSN para `SENTRY_DSN` (backend) e `EXPO_PUBLIC_SENTRY_DSN` (app).

---

## 8. Publicar as Páginas Jurídicas (`legal-site/`) em 1 minuto

A pasta [`legal-site/`](../../legal-site/index.html) contém HTML/CSS estático pronto (Privacidade, Termos, Exclusão de Conta e Suporte):
- **Cloudflare Pages (grátis):** conecte o repositório Git → Build command vazio → Output directory `legal-site` → vincule seu domínio (ex.: `pingo.app`).
- **Vercel / Netlify (grátis):** arraste a pasta `legal-site/` ou conecte o repo com root `legal-site`.
- Antes de publicar, revise os e-mails de contato (`privacidade@pingo.app` / `suporte@pingo.app`) e submeta os textos a revisão jurídica LGPD.

---

## 9. Builds e Submissão (EAS)

```powershell
cd app
# Build interna para testar widgets nativos e push no seu aparelho
eas build --profile development --platform all

# Build de produção (AAB Android + IPA iOS)
eas build --profile production --platform all

# Enviar para TestFlight e Google Play Teste Interno
eas submit --platform ios --latest
eas submit --platform android --latest
```
