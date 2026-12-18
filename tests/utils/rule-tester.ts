import { resolve } from 'node:path';
import { parseForESLint } from '@typescript-eslint/parser';
import { RuleTester } from '@typescript-eslint/rule-tester';
import type { ParserOptions } from '@typescript-eslint/utils/ts-eslint';
import { afterAll, describe, it, vi } from 'vitest';
import { registerCase, reportCallSites } from './call-sites';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = reportCallSites(it);
RuleTester.itOnly = reportCallSites(it.only);
RuleTester.itSkip = it.skip;
RuleTester.describeSkip = describe.skip;

function createRuleTester({
  filename = './tests/file.tsx',
  project = resolve('./tests/tsconfig.json'),
}: {
  filename?: string;
  // parser?: string;
  project?: string;
} = {}) {
  return function ruleTester({
    typeScript = true,
    types = true,
  }: {
    typeScript?: boolean;
    types?: boolean;
  } = {}) {
    const parserOptions: ParserOptions = {
      ecmaFeatures: { jsx: true },
      ecmaVersion: 2020,
      project: typeScript && types ? project : undefined,
      sourceType: 'module',
    } as const;
    if (parserOptions.project) {
      // Building the TypeScript program for a type-aware test file takes
      // seconds (much longer under coverage). The parser caches the program
      // per tsconfig, so build it here, while the test file is collected,
      // rather than inside the first test case and its timeout. Like
      // RuleTester, opt out of the single-run mode the parser infers from
      // CI=true: it reads files from disk, and tests/file.tsx doesn't exist.
      parseForESLint('', {
        ...parserOptions,
        disallowAutomaticSingleRunInference: true,
        filePath: resolve(filename),
      });
    }
    const tester = new RuleTester({
      defaultFilenames: {
        ts: filename,
        tsx: filename,
      },
    });
    const run = tester.run;
    // A failing case points at its fromFixture() call or, for cases that
    // have none (such as plain-string valid cases), at this run() call.
    // See call-sites.ts.
    tester.run = vi.defineHelper<typeof run>(
      (name, rule, { invalid = [], valid = [] }) => {
        const runCallSite = new Error('call site');
        run.call(tester, name, rule, {
          invalid: invalid.map((test) => {
            registerCase(test, runCallSite);
            return { ...test, languageOptions: { parserOptions } };
          }),
          valid: valid.map((test) => {
            const testCase = typeof test === 'string' ? { code: test } : test;
            registerCase(testCase, runCallSite);
            return { ...testCase, languageOptions: { parserOptions } };
          }),
        });
      },
    );
    return tester;
  };
}

export const ruleTester = createRuleTester();
