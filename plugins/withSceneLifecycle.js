const {
  IOSConfig,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// iOS 27 terminates apps built with the iOS 27 SDK that don't adopt the
// UIScene lifecycle (`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`),
// and Expo SDK 53's generated AppDelegate still creates its own UIWindow.
// This moves window creation + React Native startup into a SceneDelegate.
// Remove once the project upgrades to an Expo SDK whose template does this.
const SCENE_DELEGATE = `import Expo
import React
import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
      let appDelegate = UIApplication.shared.delegate as? AppDelegate,
      let factory = appDelegate.reactNativeFactory
    else { return }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window
    factory.startReactNative(withModuleName: "main", in: window, launchOptions: nil)

    if let url = connectionOptions.urlContexts.first?.url {
      _ = RCTLinkingManager.application(UIApplication.shared, open: url, options: [:])
    }
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      _ = RCTLinkingManager.application(UIApplication.shared, open: context.url, options: [:])
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = RCTLinkingManager.application(
      UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }
}
`;

// The window block `expo prebuild` generates in AppDelegate.didFinishLaunching.
const WINDOW_BLOCK = /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\(\n[\s\S]*?\n#endif\n\n?/;
const MARKER = '// Scene lifecycle:';
// The scene delegate class is named in Info.plist's scene manifest.
const SCENE_NOTE = `
  ${MARKER} the window and React Native startup live in SceneDelegate.

  // Linking API`;

module.exports = function withSceneLifecycle(config) {
  config = withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return config;
  });

  config = withDangerousMod(config, [
    'ios',
    (config) => {
      const projectDir = path.join(config.modRequest.platformProjectRoot, config.modRequest.projectName);
      fs.writeFileSync(path.join(projectDir, 'SceneDelegate.swift'), SCENE_DELEGATE);

      const appDelegatePath = path.join(projectDir, 'AppDelegate.swift');
      const contents = fs.readFileSync(appDelegatePath, 'utf8');
      if (!contents.includes(MARKER)) {
        if (!WINDOW_BLOCK.test(contents) || !contents.includes('  // Linking API')) {
          throw new Error('withSceneLifecycle: could not find the expected window setup in the generated AppDelegate.swift');
        }
        const patched = contents
          .replace(WINDOW_BLOCK, '')
          .replace('\n  // Linking API', SCENE_NOTE);
        fs.writeFileSync(appDelegatePath, patched);
      }
      return config;
    },
  ]);

  return withXcodeProject(config, (config) => {
    const projectName = config.modRequest.projectName;
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
      filepath: `${projectName}/SceneDelegate.swift`,
      groupName: projectName,
      project: config.modResults,
    });
    return config;
  });
};
