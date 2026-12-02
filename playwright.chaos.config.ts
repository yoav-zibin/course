import {defineConfig} from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testDir:'./audit',
  testMatch:'game-chaos.spec.ts',
  timeout:process.env.CHAOS_VM==='1'?300_000:(process.env.CHAOS_EXTENDED_CASES==='1'?150_000:90_000),
  retries:0,
  workers:2,
  reporter:[['list'],['json',{outputFile:process.env.CHAOS_REPORT||'test-results/chaos-report.json'}]],
  outputDir:process.env.CHAOS_OUTPUT_DIR||'test-results',
  use:{...base.use,serviceWorkers:'block',screenshot:'only-on-failure'},
  webServer:base.webServer&&{...base.webServer,timeout:120_000},
});
