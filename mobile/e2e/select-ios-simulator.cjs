const { execFileSync } = require('node:child_process');
const { appendFileSync } = require('node:fs');
const inventory = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '--json'], { encoding: 'utf8' }));
const runtime = Object.keys(inventory.devices).filter((key) => key.includes('.iOS-'))
  .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  .find((key) => inventory.devices[key].some((device) => device.name.startsWith('iPhone')));
if (!runtime) throw new Error('No available iPhone simulator runtime');
const device = inventory.devices[runtime].find((entry) => entry.name.startsWith('iPhone'));
if (device.state !== 'Booted') execFileSync('xcrun', ['simctl', 'boot', device.udid], { stdio: 'inherit' });
execFileSync('xcrun', ['simctl', 'bootstatus', device.udid, '-b'], { stdio: 'inherit' });
appendFileSync(process.env.GITHUB_ENV, `SIMULATOR_UDID=${device.udid}\n`);
console.log(`Selected ${device.name} on ${runtime}: ${device.udid}`);
