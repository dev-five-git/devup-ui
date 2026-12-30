# Devup UI website

English stays at the original URLs; Korean pages live under /ko and Japanese ones
under /ja. A page without a translation redirects to the English URL, including
without JavaScript. Unknown URLs still return 404.

A visitor who opens an English URL from outside the site, and whose browser
ranks Korean or Japanese above English, goes to that page when one exists. An inline
script at the top of the English `<head>` does this
(src/utils/redirect-to-preferred-locale.ts), since a static export has no
middleware. It never runs for crawlers, for navigation within the site, or once
the visitor picks a language with the header switcher, which remembers the
choice in localStorage.

The site uses next-intl for locale context and navigation. Because deployment is
a static export, it uses explicit App Router paths instead of middleware rewrites.
The shared [locale] catch-all renders translations and exports HTML redirects
for untranslated public routes. Translations sit beside their English source,
such as page.mdx and page.ko.mdx, and nothing else registers them: script.js
(run by dev, build and build:next) finds every page.ko.mdx and page.ko.tsx under
src/app/(detail) and writes the git-ignored src/i18n/pages.generated.ts. A
page's URL is its directory without route groups or [dynamic] segments, and it
renders inside the same layout.tsx files below (detail) as its English page.

## Contributing a Korean translation

Choose an issue labeled **good first issue** and **documentation**, comment to
claim it, and submit one page per PR. See the
[Korean translation issues](https://github.com/dev-five-git/devup-ui/issues?q=is%3Aissue+is%3Aopen+%22%5Bko%5D%22+label%3A%22good+first+issue%22).
Wait for [the infrastructure PR](https://github.com/dev-five-git/devup-ui/pull/881)
to merge before opening a translation PR.

### Documentation and MDX pages

1. Copy src/app/(detail)/docs/<path>/page.mdx to page.ko.mdx in the same directory.
   The existing Korean Overview is the example.
2. Translate headings, prose, tables, explanatory comments, alt text and metadata.
   Preserve API/package names, code behavior, numbers, qualifications and external URLs.
3. Keep internal links root-relative, such as /docs/installation. The shared
   next-intl Link adds the locale; untranslated targets redirect to English.
4. Set the canonical URL to /ko/docs/<path> and language alternatives to the
   English and Korean URLs. Keep the corresponding English metadata in sync.
5. Run node script.js (or restart bun dev) to pick up the new page and refresh
   search data. There is nothing to register.

Lines break between words, and not before the particle after a bracket or a quote
either, as in `css()`를: src/utils/join-korean-particles.ts sees to it in Markdown.
Nothing has to be written another way for it.

For the team page, add src/app/(detail)/team/page.ko.mdx; it reuses the team
layout automatically. No Korean directory or layout wrapper is needed. Pages
without a Korean file keep the English redirect.

### Component references and TSX pages

For a component, add page.ko.tsx, index.ko.mdx and Api.ko.mdx beside its English
files in src/app/(detail)/components/[component]/<name>. Use the English renderer at
src/app/(detail)/components/[component]/page.tsx as the composition reference;
replace its computed MDX imports with imports from the translated files. Reuse
getDemos and MdxCard, and import shared code through @/ paths.
Each example is described by the comment over it. Put its translation beside it, as
demo/1_Default.ko.md for demo/1_Default.tsx: the title in bold, and the text in the
next line. Say when it is used or what it changes first, and name the prop after that.
An example without one is described in English, which the e2e tests do not
let pass for Korean. When a comment changes, change its translation with it.
An example with words in it has a Korean one as well, demo/1_Default.ko.tsx, which the
Korean page shows and whose code is what "코드 보기" shows. It is the English file without
its comment, in other words: the same elements in the same order, which the e2e tests
check, with `labels` and `locale` where a component has words of its own on the screen.
Values that are compared or shown, such as those of Select, are translated where they
are used too. Without such a file the Korean page shows the English example, which is
right for one that has no words. When an example changes, change its Korean one with it.
The page is served at /ko/components/<name> inside the components layout.

For home, showcase and components overview, add page.ko.tsx beside page.tsx
(home is src/app/(detail)/page.ko.tsx at /ko). Translate the component
overview's Description.mdx as Description.ko.mdx beside it. Reuse the interactive
components. Shared UI copy lives in src/i18n/messages/en.json and ko.json, one
namespace per component; add matching keys to both. src/i18n/request.ts merges
the English defaults with the Korean overrides per namespace, and SiteLayout
passes getMessages({locale}) to NextIntlClientProvider. Client components use
useTranslations; server components use getTranslations({locale}) from
next-intl/server with an explicit locale. Keep state identifiers and
component/API names unchanged.

The shared header, sidebars, table of contents and search use these catalogs. Search
indexes are built by script.js: Korean MDX replaces its English entry, and other
entries stay English. A component is also found by what it is called in Korean, from
src/i18n/component-names.ko.json. Use Link and usePathname from @/i18n/navigation for internal
navigation; use next/link for static assets such as /storybook/index.html.

## Japanese

Every page has a Japanese file beside its Korean one, with `ja` for `ko`, and
e2e/landing-japanese.spec.ts fails for one that is missing or has Korean left in it.
When a page changes, change its Japanese one as well.

- Write a paragraph in one line. Japanese has no spaces between its words, and a line
  break in Markdown would be seen as one.
- Leave no space between Japanese and a name or code, as in `css()`関数.
- Write Web, and not ウェブ, as in Webサイト.
- src/components/layout/japanese.ts has its type: no space taken from between the
  letters, more of it between the lines, and lines that end between letters.
- Its font is Pretendard JP in 119 parts (public/fonts/pretendard-jp), of which a browser
  gets the ones a page needs. It has no Korean letters: Korean on a Japanese page would
  get the whole Korean font. The name of Korean in the menu of languages has two parts of
  its own (public/fonts/pretendard-ko).

## Adding a new language

Korean and Japanese are there, and the setup is for any language. Open an
issue first so the language can get a tracking issue like Korean's (#584), then
add the language in one PR and translate pages in later ones: a page without a
translation falls back to English, so a new language can start with a single
page. The examples below use `fr`; use the language's lowercase two-letter
(ISO 639-1) code, which becomes the URL prefix (`/fr/docs/overview`).

1. **Locale list.** Add the code to `LOCALES` in `src/i18n/locales.ts`. This is
   the only list of locales. It drives the next-intl routing
   (`src/i18n/navigation.ts`), the request locale (`src/i18n/request.ts`), the
   `Locale` type (`src/i18n/next-intl.d.ts`), the exported `/<locale>` routes
   (`src/app/[locale]/layout.tsx`), the browser-language redirect on English
   pages (`src/components/layout/SiteLayout.tsx`), script.js and the e2e route
   list.
2. **Messages.** Add `src/i18n/messages/fr.json` with the namespaces of `en.json`
   and only the keys you translate; English fills in the rest. Import it in
   `src/i18n/messages.ts` and add it to `overrides`; TypeScript reports a locale
   without an entry there.
3. **Pages.** Translate a page as `page.fr.mdx` or `page.fr.tsx` beside its English
   `page.mdx` or `page.tsx` (component docs: `page.fr.tsx`, `index.fr.mdx` and
   `Api.fr.mdx`), exactly as the Korean sections above describe with `ko`. Pass
   `locale="fr"` where the Korean page passes `locale="ko"`. Nothing registers
   the file: script.js (run by `dev`, `build` and `build:next`) finds every
   `page.<locale>.mdx` and `page.<locale>.tsx` for each non-English locale and
   writes the git-ignored `src/i18n/pages.generated.ts`, keyed by the localized
   URL. It also writes `public/search.fr.json`, where translated MDX replaces
   its English entry.
4. **Metadata.** Each translated page sets its canonical URL and lists its
   language alternates. Add the new URL to the alternates of the translated page
   and its English page. Component pages share `getComponentMetadata` in
   `src/app/(detail)/components/ComponentDoc.tsx`; add the locale there once
   every component page is translated, so no alternate points to a fallback.
5. **Language switcher.** Add the language, in its own words, to `LANGUAGES` in
   `src/components/Header/LanguageSwitcher.tsx`. Where the font of the other pages
   lacks letters of that name, add the part of a font that has them to `fontFaces` in
   `src/components/layout/SiteLayout.tsx`, as for 日本語.
6. **End-to-end tests.** `EXPECTED_EXPORTED_ROUTES` in `e2e/exported-routes.ts`
   adds every English route under `/fr` by itself, and the build-integrity specs
   check those files. `getTranslatedRoutes('fr')` and
   `getUntranslatedRoutes('fr')` list the `/fr` routes with and without a
   translation. Add a spec modeled on `e2e/landing-japanese.spec.ts` that checks the
   `lang` attribute, a translated heading, the switcher, search and the English
   fallback of an untranslated route. Screenshot baselines are Linux only:
   never commit baselines taken on Windows or macOS. When a change needs new
   baselines, take them from the CI Playwright report artifact.

Then run the local validation below with the new locale's URLs.

## Local validation

From the repository root, run bun install and bun run build to build packages.
Then run bun dev and bun run build from apps/landing. Verify the English,
Korean and Japanese URLs on desktop/mobile, including links, tables, code and search.

From the repository root:

```sh
node apps/landing/script.js # writes src/i18n/pages.generated.ts for tsc
bun ./node_modules/@typescript/native/bin/tsc --noEmit -p apps/landing/tsconfig.json
bun run lint
bunx playwright test e2e/landing-i18n.spec.ts
```

CI verifies both vinext and Next.js/Turbopack static exports. Limit translations
to the assigned page or shared-UI scope.
