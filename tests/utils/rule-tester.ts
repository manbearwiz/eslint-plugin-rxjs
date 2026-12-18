import { resolve } from 'node:path';
import { parseForESLint } from '@typescript-eslint/parser';
import { RuleTester } from '@typescript-eslint/rule-tester';
import type { ParserOptions } from '@typescript-eslint/utils/ts-eslint';
import { afterAll, describe, it } from 'vitest';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;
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
    tester.run = (name, rule, { invalid = [], valid = [] }) =>
      run.call(tester, name, rule, {
        invalid: invalid.map((test) => ({
          ...test,
          languageOptions: { parserOptions },
        })),
        valid: valid.map((test) =>
          typeof test === 'string'
            ? { code: test, languageOptions: { parserOptions } }
            : { ...test, languageOptions: { parserOptions } },
        ),
      });
    return tester;
  };
}

export const ruleTester = createRuleTester();
