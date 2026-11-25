// Preloaded by `bun test` (see client/bunfig.toml): gives tests a DOM and RTL matchers.
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();

// Imported after registering the DOM: RTL reads `document` when it loads.
const { afterEach, expect } = await import("bun:test");
const { cleanup } = await import("@testing-library/react");
// The dynamic import's namespace also has a `default` key, which isn't a matcher.
const { default: _default, ...matchers } = await import("@testing-library/jest-dom/matchers");

expect.extend(matchers);
afterEach(() => cleanup());
