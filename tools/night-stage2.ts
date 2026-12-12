// Compatibility entry point for the old --url, --standup and screenshot directory.
// Set TEACHER_PIN in the environment, as for multi-check.ts.
export {};
if (!process.argv.slice(2).some(arg => arg === '--out' || arg.startsWith('--out='))) {
  process.argv.push('--out', 'tools/out/night-stage2');
}
await import('./multi-check.ts');
