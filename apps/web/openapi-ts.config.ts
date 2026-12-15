import { defineConfig } from '@hey-api/openapi-ts';

// Types only: fetching goes through src/lib/umbraco.ts so it can carry Next cache tags.
export default defineConfig({
  input: `${process.env.UMBRACO_URL ?? 'http://localhost:28080'}/umbraco/swagger/delivery/swagger.json`,
  output: { path: 'src/api', postProcess: ['prettier'] },
  plugins: ['@hey-api/typescript'],
});
