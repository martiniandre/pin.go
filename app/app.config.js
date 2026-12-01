/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const appJson = require('./app.json');

const localGoogleServices = path.join(__dirname, 'google-services.json');
const resolvedGoogleServices =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync(localGoogleServices) ? './google-services.json' : undefined);

module.exports = ({ config }) => ({
  ...config,
  ...appJson.expo,
  android: {
    ...appJson.expo.android,
    ...(resolvedGoogleServices ? { googleServicesFile: resolvedGoogleServices } : {}),
  },
});
