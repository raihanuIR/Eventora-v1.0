// Launches Electron with ELECTRON_RUN_AS_NODE removed. VS Code's terminal sets it,
// which makes Electron behave like plain Node and crash on startup.
const { spawn } = require('node:child_process');
const electron = require('electron');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
if (process.argv.includes('--docker')) env.EVENTORA_DEV_URL = 'http://localhost:8080';
if (process.argv.includes('--dev')) env.EVENTORA_DEV_URL = env.EVENTORA_DEV_URL || 'http://localhost:8081';

spawn(electron, ['.'], { stdio: 'inherit', env, cwd: __dirname }).on('exit', (code) => process.exit(code ?? 0));
