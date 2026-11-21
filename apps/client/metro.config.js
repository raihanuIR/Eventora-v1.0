const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// Resolve the shared workspace package directly so a cold Metro cache doesn't depend on following
// the node_modules link (breaks on Windows junctions / Git-Bash symlinks).
config.resolver.extraNodeModules = {
  '@eventora/shared': path.resolve(workspaceRoot, 'packages/shared'),
};
module.exports = config;
