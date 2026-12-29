import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';

const config = [
  { ignores: ['.next/**', '.data/**', 'drizzle/**', 'next-env.d.ts', 'playwright-report/**'] },
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    // The rules engine must stay pure: no framework, database or network imports.
    files: ['src/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@/server/*', '@/app/*', '@/components/*', '@/dm/*', 'next/*', 'react'] },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded Rng so results replay.' },
        { object: 'Date', property: 'now', message: 'Take the time as an argument.' },
      ],
    },
  },
];
export default config;
