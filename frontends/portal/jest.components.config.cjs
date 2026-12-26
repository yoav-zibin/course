const {dirname, join} = require('node:path');

// Babel also transforms shared scripts outside the Portal dependency tree.
const babelRuntime = dirname(require.resolve('@babel/runtime/package.json'));

module.exports = {
  projects: ['ios', 'android'].map(platform => ({
    preset: 'jest-expo/' + platform,
    testMatch: ['<rootDir>/tests/components/**/*.test.tsx'],
    moduleNameMapper: {
      '^@babel/runtime/helpers/(.+)$': join(babelRuntime, 'helpers', '$1'),
    },
  })),
};
