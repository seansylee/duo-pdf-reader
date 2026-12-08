const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Xcode 27 only supports iOS deployment targets 15.0 and up, but some pods
// (SDWebImage, RNCAsyncStorage's resource bundle, ...) still declare 9.0/13.4
// and fail to build. Raise any pod target below the floor. Remove once those
// pods' podspecs catch up.
const MARKER = "MIN_POD_DEPLOYMENT_TARGET";
// Spliced into the existing post_install (see withFmtCxx17 for why), just
// before its closing `end`.
const INJECTED_LINES = `
    ${MARKER} = 15.0
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |config|
        current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current && current.to_f < ${MARKER}
          config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
        end
      end
    end
`;
const TRAILING_ENDS = /\n([ \t]*)end[ \t]*\n([ \t]*)end[ \t]*\n?$/;

module.exports = function withMinPodDeploymentTarget(config) {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      const contents = fs.readFileSync(podfilePath, 'utf8');
      if (!contents.includes(MARKER)) {
        const match = contents.match(TRAILING_ENDS);
        if (!match) {
          throw new Error('withMinPodDeploymentTarget: could not find the expected trailing `end`s in the generated Podfile');
        }
        const insertAt = match.index + 1;
        const patched = contents.slice(0, insertAt) + INJECTED_LINES + contents.slice(insertAt);
        fs.writeFileSync(podfilePath, patched);
      }
      return config;
    },
  ]);
};
