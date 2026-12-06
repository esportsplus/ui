# Standalone SCSS sorter

Run with Node 20+; no bundler, Sass compiler, or PostCSS configuration is used.

```sh
node scripts/sort-scss.mjs --check path/to/styles
node scripts/sort-scss.mjs --write path/to/styles.scss
node scripts/sort-scss.mjs --write path/to/styles another/file.scss
```

Paths resolve from the current working directory. To use elsewhere, copy
`sort-scss.mjs` into a project with `postcss` and `postcss-scss` installed, or invoke
this installed script by absolute path. Dependencies are declared in
`package.json` (development dependencies).

The sorter orders consecutive sibling selector blocks by their full selector
text and consecutive declarations by property name, recursively, using
case-sensitive code-unit order. Punctuation and vendor prefixes participate in
that order. Equal keys retain their original relative order. Comma-separated
selector lists remain intact.

Sass nested selectors such as `&-actions`, `&-inner`, and `&-nav` are sorted
within their parent too. Use `--write` to apply changes; `--check` only reports them.

Consecutive simple class selectors sharing a prefix are also grouped into Sass
nesting: `.spec-name`, `.spec-table`, and `.spec-value` become `.spec` with
`&-name`, `&-table`, and `&-value` children. This uses the segment before the
first hyphen and requires at least two matching siblings. Existing base rules
remain separate so their declarations and Sass scope are preserved. Complex
selectors, interpolation, and ordering boundaries are not crossed; groups inside
at-rules are handled within their own scope. Comments move with their rules.

Within each selector, its own `@media` blocks (declarations only) and then its
`@include tokens.state(...)` blocks are moved to just before the first `&-*` or
`&--*` sibling rule, each kind keeping its relative order. When none follow such a
rule, they stay in place and only `@media` is put ahead of states. `@media` that wraps
nested selectors (`@media (hover: hover) { &:hover {} }`) is never moved. A moved
statement keeps its spacing when the statement before it is unchanged; otherwise it
gets two blank lines after declarations and one after anything else. This runs
before sorting, so the modifiers and elements they used to split become one sorted run.

A grouped rule whose every selector is `&` or `&-element`, optionally followed by
pseudo classes, pseudo elements and attributes (`&-link, &-trigger`,
`&:hover, &[aria-expanded='true']`), sorts after the `&--*` modifier rules and
ahead of the first single `&-*` rule; groups sort among themselves by their full
text. Groups containing modifiers, classes (`&.--active`), combinators or nested
parentheses in a pseudo class sort as usual.

Leading comments move with the following statement; same-line trailing comments
move with the preceding statement. Existing whitespace and value text are
retained where possible. This organizes source; it does not impose indentation
or line wrapping.

At-rules, Sass variable assignments, interpolated property/selector names, and
transitions between declarations and nested rules divide sorting runs. Statements
never move across these boundaries. Contents of at-rules are processed recursively;
keyframe steps retain their order while properties inside each step are sorted.

Sibling rules that set one property to different values on one element at one
specificity keep their relative order, so `&:hover` stays ahead of `&:active`
and a base rule ahead of the modifier overriding it; the rest of the run sorts
around them. A hoisted `@media` or `tokens.state(...)` block that would pass such
a sibling stays where it is. Elements are compared without pseudo classes,
attributes, `--modifier` suffixes or compounded classes, and an `@include` other
than `tokens.state(...)` counts as setting every property. Conflicts across
different parents or files, and shorthand/longhand pairs, aren't detected. Sass
function evaluation order can also change. Duplicate declarations retain
fallback order.

Directory traversal skips `.git`, `node_modules`, and symlinks. Explicit symlink
targets and non-SCSS file targets are rejected. All inputs are parsed before any
write. A malformed input prevents writes for the batch; filesystem write failures
are reported but do not roll back earlier successful writes.

Exit status is 0 for success, 1 for unsorted files in check mode, and 2 for invalid
arguments, parse failures, or I/O errors. Check mode never writes.

```sh
node --test scripts/sort-scss.test.mjs
```
