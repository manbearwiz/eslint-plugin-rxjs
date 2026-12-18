/*
 * RuleTester runs each case in its own it() callback after the test file has
 * loaded, so when a case fails, no frame from the test file is on the stack
 * and Vitest can only point at RuleTester's internals. To point failures at
 * the test file instead, the helpers that test files call (fromFixture() and
 * ruleTester().run()) record a stack when they are called, and a failing case
 * puts that stack in front of its own.
 *
 * Those helpers are wrapped in vi.defineHelper(). Vitest drops every stack
 * frame up to the helper, so a recorded stack starts at the line in the test
 * file that called it.
 */

// The shape RuleTester expects for it() and it.only().
type TestFunction = (name: string, callback: () => void) => void;

const callSitesByCase = new WeakMap<object, Error>();

// Keyed by test name. RuleTester only gives it() the name, not the case.
// null means cases with different call sites share a name, so none of them
// gets a call site that might be another's.
const callSitesByName = new Map<string, Error | null>();

/**
 * Records where a test case was created. Call it from inside a function
 * wrapped in vi.defineHelper().
 */
export function recordCallSite(testCase: object): void {
  callSitesByCase.set(testCase, new Error('call site'));
}

/**
 * Links the test that RuleTester will register for a case to the case's
 * call site, or to `fallback` if the case has none.
 */
export function registerCase(
  testCase: { code: string; name?: string | undefined },
  fallback: Error,
): void {
  // RuleTester names the test after the case's name, or its code if unnamed.
  const name = sanitize(testCase.name || testCase.code);
  const callSite = callSitesByCase.get(testCase) ?? fallback;
  const existing = callSitesByName.get(name);
  callSitesByName.set(
    name,
    existing === undefined || existing === callSite ? callSite : null,
  );
}

/**
 * Wraps it() (or it.only()) so that a failing case points at its call site.
 * The error keeps its own frames after the call site's, and a wrapped error
 * (such as a rule crashing) keeps its cause, so nothing is lost.
 */
export function reportCallSites(register: TestFunction): TestFunction {
  return (name, callback) =>
    register(name, () => {
      try {
        callback();
      } catch (error) {
        const callSite = callSitesByName.get(name);
        if (callSite && error instanceof Error) {
          error.stack = [
            `${error.name}: ${error.message}`,
            ...frames(callSite),
            ...frames(error),
          ].join('\n');
        }
        throw error;
      }
    });
}

function frames(error: Error): string[] {
  return (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
}

// The escaping RuleTester applies to test names (see sanitize() in
// @typescript-eslint/rule-tester's validationHelpers), so names match.
function sanitize(text: string): string {
  return text.replaceAll(
    // biome-ignore lint/suspicious/noControlCharactersInRegex: matches RuleTester's escaping
    /[\u0000-\u0009\u000b-\u001a]/gu,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}
