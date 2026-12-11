const { execFileSync } = require('node:child_process');
const { appendFileSync } = require('node:fs');
const inventory = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '--json'], { encoding: 'utf8' }));
const runtimes = Object.keys(inventory.devices)
  .filter((key) => key.includes('.iOS-'))
  .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
const candidates = runtimes.flatMap((runtime) =>
  inventory.devices[runtime]
    .filter((device) => device.name.startsWith('iPhone'))
    .map((device) => ({ runtime, device })),
);

// Reuse an already booted simulator when possible. On macos-26, choosing the
// first (usually newest Pro) device caused a cold boot to take over 11 minutes.
// If none is booted, prefer a standard iPhone model over a Pro/Max simulator.
const selected =
  candidates.find(({ device }) => device.state === 'Booted') ??
  candidates.find(({ device }) => /^iPhone \d+$/.test(device.name)) ??
  candidates[0];
if (!selected) throw new Error('No available iPhone simulator');
const { runtime, device } = selected;
if (device.state !== 'Booted') execFileSync('xcrun', ['simctl', 'boot', device.udid], { stdio: 'inherit' });
execFileSync('xcrun', ['simctl', 'bootstatus', device.udid, '-b'], { stdio: 'inherit' });
appendFileSync(process.env.GITHUB_ENV, `SIMULATOR_UDID=${device.udid}\n`);
console.log(`Selected ${device.name} on ${runtime}: ${device.udid}`);
