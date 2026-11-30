import {defineConfig} from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testDir:'./audit',
  testMatch:'game-chaos.spec.ts',
  timeout:90_000,
  retries:0,
  workers:2,
  reporter:[['list'],['json',{outputFile:'test-results/chaos-report.json'}]],
  use:{...base.use,serviceWorkers:'block',screenshot:'only-on-failure'},
  webServer:base.webServer&&{...base.webServer,timeout:120_000},
});
