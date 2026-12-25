import {defineConfig, devices} from '@playwright/test';
import path from 'node:path';

const server='http://127.0.0.1:8138';
const script=path.resolve(__dirname,'../../e2e/tournament-server.py');

export default defineConfig({
  testDir:'./e2e',
  testMatch:'tournament.spec.ts',
  outputDir:path.resolve(__dirname,'../../tournament-results'),
  timeout:180000,
  workers:1,
  retries:0,
  reporter:[['list'],['html',{open:'never',outputFolder:'tournament-report'}]],
  use:{
    ...devices['Desktop Chrome'],baseURL:server,serviceWorkers:'block',trace:'retain-on-failure',
    actionTimeout:12000,navigationTimeout:15000,
  },
  webServer:{
    command:`"${process.env.E2E_PYTHON||'python3'}" "${script}"`,
    url:server+'/health',
    timeout:60000,
    reuseExistingServer:false,
  },
});
