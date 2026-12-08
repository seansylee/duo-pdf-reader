const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// react-native-page-flipper's published `lib/` was compiled with the Reanimated 2
// Babel plugin; its worklets have no `__initData`, which Reanimated 3 rejects in
// dev ("Cannot read property 'version' of undefined"). Resolve it from `src/`
// instead so this project's Reanimated plugin compiles the worklets.
const PAGE_FLIPPER_SRC = path.join(__dirname, 'node_modules/react-native-page-flipper/src/index.tsx');

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native-page-flipper') {
    return { type: 'sourceFile', filePath: PAGE_FLIPPER_SRC };
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
