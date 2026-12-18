import { defineConfig } from 'vitest/config';

// Tests that need the Firestore emulator: security rules and the data layer.
// Run through `npm run test:emulator` (or `npm run test:rules` for the rules alone),
// which start the emulator first.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
