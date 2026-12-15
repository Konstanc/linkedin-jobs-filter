# linkedin-jobs-filter

After switching to AI-assisted job search, LinkedIn filtering became unreliable. Even when the search query explicitly says "Remote", results can include On-site and Hybrid jobs.

To address the issue this Firefox extension hides LinkedIn job cards by workplace type. By default it shows only jobs explicitly labelled 'Remote': on-site, hybrid, and unlabelled cards are hidden. Works on LinkedIn as of Dec 2026, may break any time :)

## Features

- Filters cards on `https://www.linkedin.com/jobs/*` by the workplace type in the location line: `(Remote)`, `(Hybrid)`, `(On-site)` or unset. You can choose which to hide and which to show in the options.
- Custom search strings for Remote, Hybrid, and On-site can be added in the options for languages or labels not built in.
- Job cards can be highlighted instead of being filtered out.
- Can be turned on and off for each tab.
- Can be turned on and off for each new tab by default.
- Optionally expands truncated job and company descriptions automatically by clicking LinkedIn's "more" button.

## Supported languages

The project is tuned to work with the English interface but may or may not also work in German, French, Spanish, Italian, Portuguese, Dutch, and Polish. Use custom labels in options to fine-tune filtering in your language of choice.

## How it works

- The content script matches `https://www.linkedin.com/*` so it is already present when LinkedIn's SPA navigates into `/jobs` from another section. Filtering is active only when the path is `/jobs` or starts with `/jobs/`; leaving those paths clears hidden cards and the tab badge.
- Cards are recognized by the current results-list markup: each card is a
  `div[role="button"][componentkey="job-card-component-ref-<id>"]`.
- Each job card's text is scanned for a workplace-type label. English labels (`Remote`, `Hybrid`, `On-site`) and common localized labels in German, French, Spanish, Italian, Portuguese, Dutch, and Polish are recognized, with accent-insensitive matching and common local synonyms (for example `Vor Ort`, `Télétravail`, `Híbrido`, `Op locatie`, `Praca zdalna`). Custom strings entered in the options are checked before the built-in labels using the same accent-insensitive normalization. Matching is line-based, so a title like "Remote Sensing Engineer" is not misclassified. Cards with no recognized label are typed `unknown` and hidden by default.
- Matching cards get the `ljf-hidden` class (`display: none`). For the 2026 layout the whole single-child item wrapper (including the bordered box) is hidden, and the `<hr>` divider that follows the card is hidden with it.
  Cards are never removed from the DOM.
- A `MutationObserver` re-applies the filter as LinkedIn re-renders the list. Decisions are cached by job ID and the card's current text, because the results list is virtualized and card content may be filled in asynchronously; if the text changes, the card is re-evaluated.
- When the URL changes (SPA navigation), the cache is cleared and the new results are filtered.
- When the expand-descriptions option is enabled, the content script clicks each `[data-testid="expandable-text-button"]` ("… more") as it appears, including newly loaded job descriptions. Clicked buttons are remembered so they are not toggled again on re-renders.
- Defaults (`DEFAULTS`) are defined once in `src/filters.js`. `src/settings.js` validates and persists them in `browser.storage.local` (`hide`, `paused`, `debug`, `defaultEnabled`, `expandDescriptions`, `customLabels`). Open tabs subscribe to `storage.onChanged`, so options apply immediately without reloading LinkedIn.
- The popup reads and updates the active tab's state by messaging its content script. The content script keeps an explicit per-tab on/off override in `sessionStorage` (set by the popup), so manual choices survive reloads and navigation in that tab and are cleared when the tab closes. Tabs without an override follow the `defaultEnabled` option (enabled by default); changing that option applies when a tab is next loaded or reloaded, not to already-open tabs. If the content script is not connected yet (for example after reloading the extension), the popup asks you to reload the page.

## Tests

```sh
npm test
```

## Lint and package for AMO

```sh
npm run lint
npm run build
```

`lint` runs Mozilla's `web-ext lint`. `build` writes a build zip into
`web-ext-artifacts/`.

## Layout

| Path | Purpose |
| --- | --- |
| `manifest.json` | Firefox MV3 manifest |
| `icons/icon.svg` | Toolbar and options icon |
| `src/filters.js` | Label detection, `shouldHide` rules, and `DEFAULTS` (pure) |
| `src/extract.js` | Card extraction, hide/mark targets, divider lookup |
| `src/settings.js` | Settings validation and `browser.storage.local` persistence, using `DEFAULTS` from `filters.js` |
| `src/content.js` | Apply loop, SPA activation, signature cache, pause mode, per-tab switch state, badge reporting, observer |
| `src/content.css` | Hide and paused-marker styles |
| `src/background.js` | Per-tab badge rendering and navigation clear |
| `src/popup.html/.css/.js` | Per-tab on/off popup, status line, Settings link |
| `src/options.html/.css/.js` | Options UI |
| `test/filters.test.js` | Unit tests for the pure logic |
| `test/extract.test.js` | Unit tests for job-id and wrapper helpers |
| `test/settings.test.js` | Unit tests for settings defaults, loading, and saving |
| `test/content.test.js` | DOM tests for content-script state, popup messaging, and activation |
| `test/background.test.js` | Unit tests for badge states and navigation clear |
| `test/popup.test.js` | Unit tests for popup status, toggling, and unavailable states |

## Notes

- Firefox MV3 uses an event page (`"background": { "scripts": [...] }`) rather
  than a Chrome-style service worker.
- Only the current LinkedIn results-list layout is supported; cards are located
  through their `componentkey` attribute.
