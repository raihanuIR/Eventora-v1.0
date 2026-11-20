// One command to run the Android app in the emulator:  npm run dev:android
//  - finds the Android SDK even if ANDROID_HOME / PATH are not set
//  - checks that an emulator is running
//  - tunnels ports 4000 (API) and 8081 (Metro) from the emulator to this PC
//  - starts Expo and opens the app on the emulator
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const adb = path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');

if (!fs.existsSync(adb)) {
  console.error(`Android SDK not found at ${sdk}.\nInstall Android Studio, or set ANDROID_HOME to your SDK folder.`);
  process.exit(1);
}

const run = (args) => spawnSync(adb, args, { encoding: 'utf8' });
const devices = (run(['devices']).stdout || '').split('\n').slice(1).map((l) => l.trim()).filter((l) => /\tdevice$/.test(l));
if (devices.length === 0) {
  console.error(
    'No Android emulator or phone is connected.\n' +
    'Open Android Studio > More Actions > Virtual Device Manager, press Play on your phone,\n' +
    'wait for the home screen, then run this command again.',
  );
  process.exit(1);
}
console.log(`Using device: ${devices[0].split('\t')[0]}`);

for (const port of ['4000', '8081']) {
  const r = run(['reverse', `tcp:${port}`, `tcp:${port}`]);
  console.log(`tunnel :${port} ${r.status === 0 ? 'ok' : 'failed ' + (r.stderr || '').trim()}`);
}

const env = {
  ...process.env,
  ANDROID_HOME: sdk,
  PATH: [path.join(sdk, 'platform-tools'), path.join(sdk, 'emulator'), process.env.PATH].join(path.delimiter),
};
delete env.ELECTRON_RUN_AS_NODE;

spawn('npx', ['expo', 'start', '--android', '--port', '8081'], {
  cwd: path.join(__dirname, '..', 'apps', 'client'),
  env,
  stdio: 'inherit',
  shell: true,
}).on('exit', (code) => process.exit(code ?? 0));
