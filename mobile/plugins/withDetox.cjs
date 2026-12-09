const { withAppBuildGradle, withProjectBuildGradle, withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// Test instrumentation is generated only for APP_VARIANT=e2e.
module.exports = function withDetox(config) {
  config = withProjectBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('// AgriSure Detox repository')) mod.modResults.contents += `
// AgriSure Detox repository
allprojects {
  repositories { maven { url "$rootDir/../node_modules/detox/Detox-android" } }
}
`;
    return mod;
  });
  config = withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('// AgriSure Detox instrumentation')) mod.modResults.contents += `
// AgriSure Detox instrumentation
android {
  defaultConfig { testInstrumentationRunner 'androidx.test.runner.AndroidJUnitRunner' }
  testBuildType System.getProperty('testBuildType', 'debug')
}
dependencies {
  androidTestImplementation 'com.wix:detox:20.51.4'
  androidTestImplementation 'androidx.test:runner:1.6.2'
  androidTestImplementation 'androidx.test:rules:1.6.1'
  androidTestImplementation 'androidx.test.ext:junit:1.2.1'
}
`;
    return mod;
  });
  return withDangerousMod(config, ['android', async (mod) => {
    const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/androidTest/java/com/amana/mobile');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'DetoxTest.java'), `package com.amana.mobile;
import com.wix.detox.Detox;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.LargeTest;
import androidx.test.rule.ActivityTestRule;
import org.junit.Rule;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
@LargeTest
public class DetoxTest {
  @Rule public ActivityTestRule<MainActivity> activityRule =
      new ActivityTestRule<>(MainActivity.class, false, false);
  @Test public void runDetoxTests() { Detox.runTests(activityRule); }
}
`);
    return mod;
  }]);
};
