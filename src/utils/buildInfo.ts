const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const buildNumber = typeof __APP_BUILD_NUMBER__ !== 'undefined' ? __APP_BUILD_NUMBER__ : '0';
const commit = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';

export const APP_BUILD_INFO = {
  version,
  buildNumber,
  commit,
  label: `v${version} · Build ${buildNumber}`,
  fullLabel: commit
    ? `Spoolwire v${version} · Build ${buildNumber} (${commit})`
    : `Spoolwire v${version} · Build ${buildNumber}`,
};
