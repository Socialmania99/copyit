/* Build configuration. Store identity values come from Microsoft Partner Center (Product identity page).
   Set them as environment variables, or edit the fallbacks below:
     APPX_IDENTITY_NAME   e.g. 12345Publisher.Copyit
     APPX_PUBLISHER       e.g. CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
     APPX_PUBLISHER_NAME  e.g. Your Name or Company                                                   */
const env = process.env;
module.exports = {
  appId: 'com.copyit.desktop',
  productName: 'Copyit',
  copyright: 'Copyright © Copyit. MIT licence.',
  directories: { output: 'dist', buildResources: 'build' },
  files: ['src/**/*', 'app/**/*', 'build/icon.png', 'build/tray.png', 'package.json', '!**/*.map'],
  asar: true,
  compression: 'normal',
  electronLanguages: ['en-US'],
  win: {
    icon: 'build/icon.ico',
    target: [{ target: 'appx', arch: ['x64', 'arm64'] }, { target: 'nsis', arch: ['x64'] }, { target: 'portable', arch: ['x64'] }]
  },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, shortcutName: 'Copyit', uninstallDisplayName: 'Copyit', deleteAppDataOnUninstall: false },
  portable: { artifactName: 'Copyit-Portable-${version}.exe' },
  appx: {
    applicationId: 'Copyit',
    displayName: 'Copyit',
    identityName: env.APPX_IDENTITY_NAME || 'REPLACE.Copyit',
    publisher: env.APPX_PUBLISHER || 'CN=REPLACE-WITH-PARTNER-CENTER-PUBLISHER-ID',
    publisherDisplayName: env.APPX_PUBLISHER_NAME || 'REPLACE WITH PUBLISHER NAME',
    backgroundColor: '#f6f3ff',
    minVersion: '10.0.17763.0',
    maxVersionTested: '10.0.26100.0',
    capabilities: ['runFullTrust', 'microphone', 'webcam'],   // runFullTrust: desktop app. microphone + webcam: only used when you switch on narration or the webcam picture-in-picture in the Capture Studio
    showNameOnTiles: false,
    languages: ['en-US', 'es-ES', 'fr-FR', 'de-DE', 'pt-BR', 'it-IT', 'ru-RU', 'ar-SA', 'hi-IN', 'ja-JP', 'ko-KR', 'zh-CN', 'zh-TW'],
    customExtensionsPath: 'build/appx-extensions.xml',
    artifactName: 'Copyit-${version}-${arch}.appx'
  }
};
