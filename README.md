# @esportsplus/ui

A reactive component library built on compile-time template transformations. Provides typed, tree-shakeable UI components with integrated SCSS theming.

## Installation

```bash
pnpm add @esportsplus/ui
```

## Dependencies

- `@esportsplus/frontend` - Tagged template literals with compile-time transforms and reactive state management
- `@esportsplus/action` - Response/error handling
- `@esportsplus/utilities` - Core utilities

*https://github.com/Chainlift/liftkit* temporarily trying liftkit rules

## Quick Start

```typescript
import { button, form, input, select } from '@esportsplus/ui';
import { html } from '@esportsplus/frontend';

// Simple component
html`${button({}, 'Click Me')}`;

// Form with validation
html`
  ${form.action({
    action: async ({ input: data }) => {
      const result = await api.submit(data);
      return result.ok ? { errors: [] } : { errors: result.errors };
    }
  }, html`
    ${input({ name: 'email', type: 'email' })}
    ${button({}, 'Submit')}
  `)}
`;

// Select with reactive state
html`
  ${select({
    options: { a: 'Option A', b: 'Option B' },
    selected: 'a'
  }, (state) => html`Selected: ${state.selected}`)}
`;
```

## Components

### Form Controls
| Component | Description | Variants |
|-----------|-------------|----------|
| `input` | Text input with validation state; `input.scrub` is a numeric `input` whose label scrubs the value on drag (Shift ×10, Alt ×0.1, optional pointer lock) over a tape measure; arrows step, Escape restores; `input.tag` is a chip field turning typed or pasted text into tags that form in place, nudge on duplicates, and go on a double Backspace; `name` submits `name[]` | `input.scrub`, `input.scrub.field`, `input.scrub.label`, `input.tag`, `input.tag.field` |
| `textarea` | Multi-line text input; `autoresize` animates height between its minimum and maximum, respecting reduced motion | - |
| `checkbox` | Checkbox with label; `checkbox.group` builds a checklist with a select-all header (mixed state), optional counter, and Shift-click ranges | `checkbox.group` |
| `radio` | Radio button group | - |
| `range` | Range slider; add `class: 'range--slider'` to `range` or `range.filter` for the compact slider appearance (replaces the standalone `slider` component); `orientation: 'vertical'` supports vertical single and dual thumbs, with height set by `--vertical-size` (default `176px`); `range.filter` is a range filter with rolling-digit values, a Clear button, a ghost preview of where a click would stretch the selection, and scale ticks; a number `value` gives one thumb, a pair gives two that stop at each other; `fields` adds editable min/max `input` fields, `disabled`; `state.low`/`state.high`, `format`, `prefix`, `step`, `ticks` | `range.filter` |
| `search` | `search.input` is an `input` with a magnifier at its start and shortcut keycaps (`kbd`, shown only; the host binds them) at its end, floating over it; `search.button` is a `button` dressed the same way, its `label` where the field's placeholder sits, for opening a search that lives elsewhere. `search.input` given a `query` (`{ query }`) binds the field to it, and Escape clears a held query, taking the key's default. `search.drawer` is a field whose panel opens around it on focus or a press: its `state` (`{ active, query }`) holds the query, a first Escape clearing it and a second (or a press outside) closing the drawer; rows spread `search.drawer.row({ onselect, order?, visible? })` to take the arrow keys, which move a `--highlight` (mirrored in the field's `aria-activedescendant`) in `order` then document order, and Enter calls the highlighted row's `onselect`; `backdrop`, `glass`, `hints` and `legend` dress it, and `static` leaves it open with the keys and query to its host, as the command palette does. Both take the input's and button's own fill and size modifiers (`input--surface-primary`, `input--compact`, `button--surface-primary`, `button--tactile`) | `search-input`, `search-button`, `search-keys` |
| `select` | macOS-style listbox that opens in the top layer with the selected option over the trigger, with typeahead and hover scrolling; a `highlight` layer follows the pointer and arrow keys across its options, and an option's `icon` shows before its label in its row and in the trigger, every row keeping the icon's slot once any option has one. `select.arrow`, `select.option`, `select.panel` and `select.trigger` key attributes onto those parts. `select.expand` is a compact single choice: a button showing the current option that morphs into a row of every option over itself (`openOn: 'click' \| 'hover'`) | `select.expand` |
| `switch` | Toggle switch; `switch.group` builds the same group as `checkbox.group` with switches, the select-all knob resting midway when mixed | `switch.group` |
| `tasklist` | Checklist that strikes through checked tasks and moves them below the open ones; `ordered` keeps both groups in task order, `sortable` lets rows be dragged within their group | `tasklist.checkbox`, `tasklist.content`, `tasklist.description`, `tasklist.item`, `tasklist.label`, `tasklist.row` |
| `form` | Form wrapper | `form.action`, `form.input` |
| `cc` | Payment card form (`input` fields) with a live card preview that flips for the CVC, brand detection, caret-safe formatting and Luhn/expiry validation; `onvalid` receives brand, last 4, expiry and name | `cc.field`, `cc.submit` |
| `colorPicker` | Saturation pad, hue/opacity sliders (`range`), hex field (`input`) with a `button.copy`, and an animated recent-colors row (hidden while empty; `recent: false` leaves it out entirely); `value` is required, no surface of its own, so place it in a `card` | `colorPicker.swatch` |
| `inlineEdit` | Click-to-edit text that swaps in an `input` (or `textarea` with `multiline`) without moving a glyph; Enter/blur saves, Escape cancels, `onsave` fires. `inlineEdit.rich` edits markdown in place as a controlled editor: the text is a document of blocks and marks rendered by the template, every input (typing, deleting, Enter, formatting, paste, drop, an input method's composition) changes that document rather than the DOM, and it keeps its own undo/redo (Mod+Z, Mod+Shift+Z/Mod+Y). `features` whitelists what each field allows (bold, italic, strike, code, highlight, link, heading, quote, codeblock, bullet, ordered, task, clear, copy), and only those appear in its selection toolbar, shortcuts, pastes and saved markdown. `status: true` (or a `{ phase, savedAt }` object to read or drive it) shows the save status under either field: unsaved while the edit differs, saving while a promise returned by `onsave` is pending, then saved, rolling to "Saved 3 min ago" | `inlineEdit.display`, `inlineEdit.field`, `inlineEdit.status`, `inlineEdit.rich.editor`, `inlineEdit.rich.status`, `inlineEdit.rich.toolbar`, `inline-edit--seamless` |

### Interactive
| Component | Description | Variants |
|-----------|-------------|----------|
| `button` | Standard button, filled by `button--black`, `button--primary` (the theme's ink, lettered in the page color), `button--surface` (its raised surface), `button--surface-primary` or `button--white`; `button.star({ active, onclick })` is a star outlined until `active()` holds, then filled, that squashes while pressed and springs back; `icon` swaps the star for another outline SVG, and `button.bookmark` is it drawn as a bookmark; `button.copy` is an icon button copying `value` (a string or a function read on click) whose copy icon turns into a check that draws in, then back after `timeout` ms (default `3000`), with `label`, `success` and `error` as its accessible name per state, shown beside the icon with `text: true`; `button.faces(status, faces)` stacks keyed faces in one grid cell and shows the one whose `key` matches `status()`; `button.morph` runs an async `onaction` through idle, loading, success and error, carrying the status as a `button--morph-{status}` class (also readable through a passed `state`), collapsing to a circle while `compact(status)` holds (default: loading and success), shaking on error and announcing `announce[status]`; its content is yours, layered with `button-morph-text` (mark the shown one `--active`) and `button-morph-icon--loading` / `--success`; `button.morph.save` is the ready-made save (`onsave`, `label`, `retryLabel`) that morphs into a spinner circle and confirms with a check, coloured by its `--background-default`; `button.sort({ direction }, label)` is a bare column-header button, its label beside a caret over a caret: the one pointing the way `direction()` (`'asc'`, `'desc'` or `null`) sorts lights up and the button is `--active` while it sorts; the carets are `svg/chevron.svg` turned up and down, tuned by `.button-sort-caret`'s `--size` and `--opacity-default` / `--opacity-active` and `.button-sort`'s `--gap-vertical` (measured between the strokes) | `button.bookmark`, `button.copy`, `button.faces`, `button.morph`, `button.morph.save`, `button.sort`, `button.star`, `button--black`, `button--primary`, `button--surface`, `button--surface-primary`, `button--white` |
| `toolbar` | Bar of flat buttons on a raised surface, as the inline editor's formatting toolbar is (which reuses its button and divider styles), built from consumer-defined items: `toolbar.button({ label, hint, icon \| thumbnail, ...attributes })` spreads the consumer's attributes (`onclick`, `aria-pressed`, ...) on the button, its label and hint (text or a function) naming it and showing on hover, `toolbar.item(render, { hint, label })` carries any control (a select, a field), `toolbar.divider()` separates groups, and `toolbar.drawer()` places the drawer's button; as a toolbar it takes one tab stop that the arrow keys, Home and End rove between its controls, and `sortable` (on in a dock) lets buttons drag, with one `tooltip.shared` label gliding between them after `delay`, `arrows` paging through whole buttons once they outgrow the bar, and `direction` (`n`, `s`, `e`, `w`) setting the side the drawer and labels open toward, east and west standing it upright; `drawer` morphs the bar into a panel of the `apps` buttons laid out like `command`, with an optional `search` and arrow keys and Enter, `alphabetical` laying its buttons out under `#` and A to Z headings with a rail of the letters beside them that swells under the pointer and scrolls to each letter it passes, `groups` letting a button let go over another on the bar (or in a group's panel) group with it, or over a group join it at its end, what it is over swelling as it is reached, each group (`toolbar.group({ items, label })`) a 2x2 preview opening a panel of its members that sorts by dragging and is named in place by an `inlineEdit` (`onrename` reports it), nests groups, the ones on the way in listed above it as a dimmed menu panel whose rows go back to them, closes as a button is carried out of it and gives way to its last member, `labels` naming the bar's buttons under them instead of on hover, buttons dragging between bar and drawer and one thrown off the bar going back to it (`state.active` opens it, `onsort` reports each move); `mode: 'dock'` makes the buttons apps that launch with a hop-and-squash and light a running dot (per-item `state.running`, `onlaunch`) | `toolbar.button`, `toolbar.divider`, `toolbar.drawer`, `toolbar.group`, `toolbar.item` |
| `tooltip` | Popup content that comes out of its trigger; a tooltip or menu reopens on the side it last opened on while it still fits there, and otherwise tries the opposite side, then the other axis (a first open tries above and below first, whichever has more room), kept `--viewport-margin` (default `--size-200`) off the window's edges and capped to the room it has, past which it scrolls; `--height` on a `tooltip.menu` panel (set through `[tooltip.menu.panel]`) caps it lower still, e.g. `calc(var(--item-height) * 8.5)`, and the menu places it by that height; `axis: 'x' | 'y' | 'c'` (on `tooltip.onclick`, `tooltip.onhover` and `tooltip.shared`) keeps it beside its trigger, above and below it, or over it centered on the trigger's center, scaling out of that center. `tooltip.onclick` and `tooltip.onhover` open their content in the top layer, so no scrolling or clipping ancestor cuts it off (`--morph` content stays in flow, as its goo bridge can't reach the top layer). Their content is rendered afresh on every open and removed once the close has played out; `persist: true` (default `false`; on every tooltip, `tooltip.onhover.trigger` and `tooltip.hint` included) renders it on the first open and keeps it, hidden, through every close after: a `tooltip.menu` or `tooltip.context` keeps its root panel while branch panels still render as they are drilled into, and a `tooltip.shared` keeps its surface and each trigger's content from the first time it shows until that trigger leaves the document. Every floating surface (tooltips, menus, selects, the code editor's cards) is placed by script and follows its trigger through scrolls and resizes while open, rather than by CSS anchor positioning, which only reached every engine in 2026. `tooltip-content--expand` / `tooltip-message--expand` content, like `tooltip.menu({ expand: true })`, covers its trigger instead and grows out of it, keeping the corner it last grew toward on each axis that still fits; `--morph` grows out from behind it; `tooltip.menu` panels scroll their rows with the scrollbar modifier and `scroll-padding-block`, branch panels lift to stay on screen, and `align: 'end'` hangs a menu from its trigger's end edge; `tooltip.onhover` also opens on keyboard focus and closes on Escape, and `tooltip.onhover.trigger({ axis, delay, state })` is the same behaviour to spread on your own `.tooltip` element; `delay: { open?, close? }` (ms, on `tooltip.onhover` and `tooltip.shared`; each left out is instant) holds the pointer before opening and after leaving, and for 500ms after a delayed tooltip closes the next opens at once, without its entrance; `tooltip.menu` is a keyboard menu (arrows, Home/End, Escape returns focus, Tab closes), whose items with `checked: () => boolean` are `menuitemcheckbox` rows led by a checkbox showing whether it holds, checked in the panel's own fill (a bare check, no box), that toggle without closing, items with `text: true` are their `label` as a block of wrapping prose the keys pass over and that is never chosen, and items with `section: true` and `items` are a heading, led by its `icon` if given, over those rows in the same panel that folds them away on a click or Left/Right (`collapsed: true` starts it folded; the rows follow it in arrow-key order while open), the menu that opens in the top layer, above every stacking context around it, and closes once an option is chosen, `highlight` (default `false`; `true` or the highlight's own attributes) glides a layer between its rows on hover and keyboard focus in place of each item's own fill, its panels a surface whose item hover and pressed fills and highlight are surface primary, `tooltip-menu--surface` restoring that fill on the menu or any ancestor (such as a `button.split`); `tooltip.context` is the same menu over a region instead of a button, opened where it is right-clicked or held by a touch for 500ms (iOS fires no `contextmenu` for a long-press), its region `--active` while it is open; `tooltip.nestedMenu({ animate, items, onnavigate, state })` is a drill-down menu whose `items` nest to any depth: a branch's panel grows out of its row over the dimmed parent, and its header or the parent's scrim goes back; arrows/Home/End move, Right/Left drill and return, Escape goes back a level then closes (`animate: false` skips the motion, `tooltip.nestedMenu.trigger` styles the button); `tooltip.shared({ axis, delay, dismiss, interactive, state, ...attributes })` is one tooltip for any number of triggers: spread `tip.bind(content)` on a trigger (a string, or a function returning a template, rendered on every open), or `tip.delegate({ content, edge, selector })` on a container to make every matching descendant a trigger (default `[data-tooltip]`, its value the content; `edge` lines the tooltip up past the container's edge, beside it on the `'x'` axis, else above or below), and place `tip.render()` once, carrying the remaining attributes; it opens in the top layer beside the trigger, flips when out of room, and glides between triggers while its content slides in the direction of travel; `interactive` makes it a card the pointer can enter, toggled by taps and keys, with Tab carried into it; `dismiss` is a selector whose clicks inside close it (`'a[href]'` for navigation); `state.active` is whether it is open and `state.index` which bound trigger, numbered in `bind()` order (-1 for none), and setting it opens that trigger; `tooltip.spotlight({ clip?, header?, trigger? })` opens a `tooltip.onclick` from a press anywhere on a row: `row(value)` gives the row's `attributes` and the `state` for a `manual` tooltip, `backdrop` goes on its `[tooltip.onclick.backdrop]` to cut the row out of the dimmed page, `focus.open` is the open row's value; `clip` and `header` name the scroller and its sticky head that bound the cut-out, and `trigger` the button that opens the row for the keyboard, every other link and button in it keeping its own press | `tooltip.context`, `tooltip.menu`, `tooltip.nestedMenu`, `tooltip.onclick`, `tooltip.onhover`, `tooltip.onhover.trigger`, `tooltip.shared`, `tooltip.spotlight`, `tooltip-menu--surface` |
| `accordion` | Collapsible sections driven by `state.active`, `accordion(attributes, content)` taking `content` as a function, rendered as it opens and removed once its close has played out (a `lines` accordion, which always shows its first lines, keeps it); `group` (from `accordion.group()`) keeps at most one member open, closing the rest when one opens, and `accordion.group({ required: true })` keeps exactly one open, reopening a member closed while nothing else is. Several opened at once leave the last to join or open; a required group opens its first member when none starts open. Members join while mounted | `accordion.group` |
| `clipboard` | `clipboard.write(value)` copies text, resolving `true` once it lands and `false` if the browser refuses | `clipboard.write` |
| `command` | ⌘K/Ctrl+K command palette on `overlay` + `input`: substring-then-subsequence matching with highlighted runs, grouped results, arrow/Enter keys, `onrun`; `tabs` adds a row of tabs under the search, marked by `highlight`, whose views are `frame--swap`s, drifting in from their side, and cycle with Tab/Shift+Tab (All leads with recent commands, persisted through any `store` implementing `get`/`set`, then lists every command; each command group gets its own tab; a Shortcuts tab lists `shortcuts`); setting `state.tab` (`'all'`, `'shortcuts'` or a group name) switches views and clears the search. `render(groups)` supplies custom result markup: each item exposes its `label`, highlighted `content`, command `id`, and `attributes` to spread onto the option element so selection and keyboard navigation keep working. Icons are sprite ids. The built-in trigger, and `command.search.trigger` beside a separately mounted `command.search.modal`, is a `search.button` that opens the palette and shows its hotkey; the palette's own field is a `search.input`; `command.trigger` passes attributes to it | `command.dialog` (e.g. `overlay--glass`), `command.input`, `command.option`, `command.trigger`, `command--centered`, `command-dialog--glass` (via `command.dialog`) |
| `editor` | Editor family under one namespace. `editor.code` is a source editor on a persistent native textarea editing an `EditorDocument` that keeps its own undo history: syntax colors (TypeScript/TSX, JavaScript, CSS/SCSS, HTML, JSON, Python, Markdown), line numbers, multiple and rectangular selections, find/replace, go to line, folding, wrap, visible whitespace and a minimap; `options.services` adds completion, hover and diagnostics from a language-server `transport` (or completes from the document's own words); `editor.markdown` renders Markdown in place and edits one block at a time; `editor.code` adds sticky scroll, color swatches, links, unicode warnings, rulers, a git gutter (`baseline`), keybinding overrides (`keybindings`, exported `commands`) and merge-conflict lenses; `editor.tree` is the file tree, with drops from the desktop (`operations.import`), dragging files out (`export`) and next/previous change or problem; `editor.diffs` is a split or unified diff viewer and `editor.diffs.merge` a three-way merge editor; `editor.workspace` combines them with an explorer, tabs, quick open and file operations over a host you supply, laid out by `shell`: the explorer is a static sidebar on the side `explorerSide` names (opening and closing with the `explorerOpen` preference), each open file is a tab that splits, docks and drags like any panel, a file opens once across the layout, and the model's `layout` (a `shell.state()`) holds where every tab sits while `state.tabs` holds their documents; the host's `session` stores that layout as `layout`, its files named by path; `editor.viewer` shows source read-only with syntax colors, line numbers, folding, wrap, visible whitespace, a minimap and an optional copy button, without the editor (import `@esportsplus/ui/editor/viewer` directly to leave the rest of the family out of the bundle) | `editor.code`, `editor.diffs`, `editor.diffs.merge`, `editor.markdown`, `editor.tree`, `editor.viewer`, `editor.workspace` |
| `alert` | Notifications | error, info, success types |
| `chatMinimap` | Rail of lines mapping a conversation, one per turn: the hovered line swells its two neighbours either side, one gliding `tooltip.shared` card previews each turn's `title` and `description`, previous/next buttons step through the thread, and `state` (`start`/`end`) lights the turns in view. `turns` may be a `ReactiveArray` so the rail grows with the chat; `chatMinimap.spy({ state, turns })` drives `state` from an `IntersectionObserver` on the thread and its `scrollTo` is the `onnavigate` | `chatMinimap.card`, `chatMinimap.description`, `chatMinimap.item`, `chatMinimap.items`, `chatMinimap.label`, `chatMinimap.line`, `chatMinimap.nav`, `chatMinimap.preview`, `chatMinimap.title`, `side: 'left'` |
| `pagination.cards` | Previous and next links as two cards, each a small `label` (default 'Previous'/'Next'), a `title` and an optional `description`; the chevron nudges the way it points on hover and focus, and a lone next card keeps the right column | `{ next, previous }`, each `{ description?, href, label?, title }` |
| `pagination.arrows` | The same links as two square arrow buttons; a missing side stays in place, disabled, so the pair never shifts | `{ next, previous }` |
| `nav` | `nav.tree` link tree marking the active link with a gliding `highlight`: given its attributes as `[nav.tree.highlight]`, `true` for its defaults, left out for none: a pill, or with a `border` a `highlight--rail` along a rail on that edge; `nav.toc` table of contents, a `nav.tree` of one group with `{ border: 'left', fill: false }`; `nav.spy(ids)` marks the section in view within whichever ancestor scrolls it | `nav.tree`, `nav.toc`, `nav.spy` |
| `sortable` | Drag-and-drop reordering of a reactive list's items, across lists with `group`; with `onthrow`, an item let go outside every list is thrown out of its list, flung on the way it was going and fading to nothing; with `combine`, letting an item go over the middle of another hands the two to `oncombine` instead of sorting them, the other marked `sortable-item--target` meanwhile, and sorting waits for the pointer to settle near an item's edge; with `outside`, drop targets that aren't lists: while the pointer is over no list, `over(item, x, y)` names the element under it, which carries `--over`, and letting go there takes the item out of its list and hands it to `ondrop`; `disabled(item)` keeps an item from being picked up; `accepts(item)` on a list turns away items dragged in from another list of its group, which pass over it as though it weren't there | `sortable--{effect}` modifiers |
| `player` | Video player for `items`, each `{ src, title, content?, poster?, seconds?, silent?, timestamps? }`; `state` (a `player.state({ ... })`) is reactive both ways: write `captions`, `index`, `muted`, `paused`, `speed`, `time` or `volume` to control it, and read `buffered`, `ended`, `full` and `length` as the video reports them; `paused: false` plays it on its own, turning back to `true` where the browser won't without a press (most only allow it `muted`); `active` makes its keys (Space or K, arrows, C, F, M) work from anywhere around it rather than only while the focus is in it; `close` takes the close button's attributes and shows it; `labels` replaces its wording; `onend(item)` is told of each video played to its end; `silent` items have no sound control | `player.state` |
| `story` | Auto-advancing stories, each any `Renderable`, on a `frame--slide` track filling the card, with segmented progress bars overlaid on top whose CSS fill is the timer (`--duration`, or `duration` in ms); `story--float` moves the bars to a row beneath the card, and `story--dots` draws them as dots whose active one stretches into a pill the timer fills; tap the left third to go back (replaying the first story) and the rest to advance, drag or flick between stories (rubber-banding at the ends), press-and-hold, hover or Space to pause; past the last story, `repeat` returns to the first (dragging it in after the last), otherwise it stops with its bar full; `state.done` turns true the first time the last story is finished; links and controls inside a story keep their own clicks | `story--float`, `story--dots` |

### Display
| Component | Description |
|-----------|-------------|
| `confirm` | One dialog, on `overlay`, for every question its host asks before something is lost: `confirm({ cancel? })` returns `render()` to place it and `ask({ action, onclick, text, title })` to open it and `cancel()` to close it; each question's `onclick(go)` runs once, with `true` if the action is pressed and `false` for Cancel, Escape, a press outside, `cancel()` or a newer question | - |
| `counter` | Rolling-digit number with locale-aware currency formatting, sized by the surrounding `font-size`; `--color` sets the digits (`counter--inherit` takes the text color) and a `--fill` gradient replaces it (`counter--shade`); screen readers get the formatted value |
| `loader` | Loading spinner |
| `loading` | Border loading indicator |
| `typewriter` | Animated typing effect; `typewriter.retype` is a headline word that is selected and typed over with a jittered, human rhythm, landing whole words under reduced motion. Both share the caret variables and `--block`/`--hard`/`--underscore` modifiers. `typewriter.rotate` is a rotating word (`state.index`, `state.paused`) whose shared letters glide into place while the others blur out and in; `typewriter-rotate--accent` |
| `group` | Items in a row that wraps, spaced by `--gap-horizontal` / `--gap-vertical`; `group--column` stacks a `group-label`, a control and a `group-description` / `group-error` / `group-footer` under it, `group--grid` sets the label beside the control (held to `--control-width`) with the description on its own line, `group--row` holds every item on one line without wrapping, `group--header` bolds the label, `group--invalid` reddens the description; `group-item--overlay` items float over a control's start or end (by which side of it they're written on), which `group()` measures and pads the control to clear; attributes under `[group.highlight]` add a `highlight` behind the items; `button--group` items sit joined as a segmented control, medium weight while `--active` | `group.highlight`, `group-item--overlay` |
| `shell` | The app frame: tabbed groups of surfaces in resizable splits, in a main area between a sidebar on either edge, above a bottom dock. Built from a `catalog` of kinds (`title`, read reactively, `render`, optional `icon`, `description`, `shortcut`, `multiple`, `addable: false` to keep a kind out of `+` and the launcher, `tooltip`, `tab(surface)` returning `attributes` spread on the tab, `badges` after its title (a `shell-tab-count` element among them is styled as a count) and an `icon` in place of the kind's, and `menu(surface)` returning the tab menu's items in place of the layout's own) and a `shell.state()` holding the layout (`root`, `open` for which docks start open, `closing(surfaces)` asked before a close takes surfaces away, which keeps them by returning or resolving `false`, `picked(surface)` told of a surface whose tab is pressed, and an optional `store`, any `@esportsplus/web-storage` `Local<{ shell: Saved }>` or object with its async `get` / `set`, which restores each mode's tree and docks once it reads back unless the tree changed first, and saves them after each change from then on (nothing is saved before it has read back, so a slow store keeps what it holds until then), and `sharing`, the areas that trade tabs: `main` (the bottom dock included) `'all'` or `'none'`, `sidebar` `'all'`, `'sidebars'` (only the other sidebar) or `'none'`, both `'all'` by default; moves within an area are always allowed, a move between two needs both to allow it, the drop targets offer only what the dragged tab can reach, and `state.shares(surface, placement?)` answers whether a surface may move to an area); besides its moves and closes the state can `replace(previous, surface)` in place without asking `closing`, `load(root)` a whole tree, and `back()` step back one view as a double click does, returning false once there is nothing left to step out of; `empty` renders what an empty group or main area shows in place of the launcher; `[shell.search]`, when given, leads the launcher with a search field in place of its plus, narrowing its menu to the rows whose label holds what is typed (`/` focuses it, Enter opens the first row left), and passes its attributes to the field, such as a `class` or `placeholder` (`{}` for the field as it is); `held` sets what a group's `+` does with a kind open in another group: `'hide'` leaves it out, `'move'` (default) moves its tab into the group, leaving it out when it's in an area the group's doesn't share with, and `'show'` brings its tab forward where it is; `icons: true` shows tabs as their kind's icon alone, closed from their menu, and `sidebars: { left, right }` give each sidebar a `label`, `grip: false` to leave the grip off its closed edge (so only its toggle opens it), `hover` to peek while the pointer rests on its edge, `resizable` to drag its inner border, and `toggle: false` to leave its corner toggle out for an app that opens it from a control of its own (no header then keeps room for one); `[shell.toggle]` passes attributes to every sidebar toggle, such as a `class` to place it (its `aria-controls`, `id` and handlers stay the layout's); `[shell.highlight]` passes options to every tab strip's highlight, such as `surface: true` to fill the tabs from a surface stepped up from the strip's (set `--surface-step` on `.shell-tabs-highlight.highlight.--surface` to move it), with any `class` added to `shell-tabs-highlight` and its `target` kept the layout's; a sidebar named there always shows, with its toggle unless `toggle: false`, and a sidebar's last group stays when its tabs close, showing the empty state until it is filled or closed. `tabs: { icon, scrollbar }` set every group's tab strip: `icon: true` leads each titled tab with its kind's icon, which otherwise marks the kind in the add menu alone, and `scrollbar` passes scrollbar options over the strip's hidden horizontal bar, such as `fade: true` to shade the edges it scrolls past. A panel's root element, a sidebar frame's and the launcher take the scrollbar modifier's bar when they scroll (thin, without arrows, wider while hovered) with no class of their own; the rules carry no specificity, so a panel's own scrollbar styles, the modifier's included, win, and a scroller deeper in a panel takes the modifier itself. A group's `placement` (`left`, `right`, `bottom`) docks it. A group with `fit: true` is sized to its panel's content as a default: while it holds one surface, in a column split nobody has resized, the layout measures the panel to the end of its root's last child in flow and gives the group that height, up to 80% of its split, and again whenever the content, the split or the layout changes; a resize, by a separator or `state.resize`, marks the split `sized: true` in the tree, which the `store` saves with it, so the group keeps that size from then on wherever the layout is restored, while a fit is not saved on its own and never keeps a stored tree from reading back. Tabs drag to reorder, into another group, onto a group's half to split it, or onto the strip along the left, right or bottom edge to dock there; separators resize, a double-clicked header maximizes, groups clicked with Ctrl (⌘ on Apple platforms) held fill the main area together once it is let go (Esc cancels), or at once when a press with it held sweeps across them and is released; in a layout nested inside a group the innermost layout picks, and a double click on any header steps back one view at a time (out of a maximized group, then each zoom in turn, restoring the group maximized before it) until the layout is back at its own view, where it maximizes again; tabs carry a close menu. `+` and an empty group's launcher open a kind; the launcher stands in for `+` in an empty group's strip. Each surface renders once and moves between slots, keeping its state until its tab closes. A surface with `sortable: false` stays in its group; alone there, the group is static, showing it without tabs and taking no drops, and a static sidebar swipes closed toward its edge. Sidebars toggle from their top corner (`state.toggle(placement, open?)`), open by clicking or dragging their edge unless `grip: false`, and, when `resizable`, resize from their inner border between `--sidebar-min-width` and `--sidebar-max-width`, never leaving the main area narrower than `--main-min-width` (`320px`); `--space` is their width until resized, `--toggle-size` sizes the toggles, `--inset` sets how far they and the tab strips sit in from the layout's edges and `--slide-duration` / `--slide-timing-function` time the motion. At or below `narrow` (default `1024`) px of the layout's own width the layout is mobile, otherwise desktop (`state.mode(mode)`, read as `layout.mode`): one sidebar opens at a time, pushing the main area aside, and the main area shows the desktop tree unchanged until it is rearranged in mobile (tabs moved, split, docked, opened or closed, or panes resized; picking a tab is not), which gives mobile a tree of its own, used each time the layout is mobile again and saved by the `store` beside desktop's. The docks follow the same rule: whether each sidebar and the bottom dock is open, its size, and each sidebar's `style` (`'overlay'`, `'shift'` or `'shrink'`, set by `state.style(edge, style)`) are desktop's in mobile too until one is opened, closed, resized or restyled there, which gives mobile docks of its own. `Saved` is `{ root, mobile, docks: { desktop, mobile } }`, `mobile` null in either place while it shows desktop's, and a stored value without `docks` restores its trees alone. `shell.state({ mobile })` sets mobile up front, as a tree or as `{ root, open, style }` where each part left out starts as desktop's, and `load(root)` replaces both trees. The main area's top right header shows a monitor (Desktop layout) or a phone (Mobile layout). A static group docks whole into an empty dock (`state.dock`). Each sidebar, the main area and the bottom dock rebuild only when their own groups change | `shell.state` |
| `highlight` | Layer that glides behind its parent's children on hover and focus and rests on the `--active` one (`target` for nested items, `hover: false` for the active layer only); `border: 'bottom' \| 'left' \| 'right' \| 'top'` adds an edge border to the active layer with both fills kept `--border-inset-horizontal` / `--border-inset-vertical` clear of it, `fill: false` drops the active background, `--glide-tail-duration-active` longer than `--glide-duration-active` stretches it toward the next item, `--inset-horizontal` / `--inset-vertical` pull the fill in from the item; it marks its parent `--highlight-container` while it is in it, which gives the parent `position: relative` and `isolation: isolate` in a single-class rule, so a parent that must stay absolute, fixed or sticky sets that with a more specific rule; the mark lands as the highlight connects, a frame after rendering, so a parent measured as it renders (offsets of its children read against it) carries the class in its own markup instead; `surface: true` fills both layers from one surface stepped up from the container's, as on a `group--surface` track, and `highlight--primary` from the surrounding surface's primary fills; `highlight--rail` on the highlight and `--highlight-rail` with `--highlight-rail-{bottom,left,right,top}` on its container make tabs along a rail at `--rail-width`, the border on the same edge lying over it. The highlight is a boxless `highlight` holding a `highlight-hover` and a `highlight-active` layer; its `class` and other attributes, and so the variables above, go on the `highlight`, which the layers inherit from, while a property for the layers themselves (such as `border-radius`) targets them |
| `ellipsis` | Animated dots |
| `icon` | SVG sprite, `icon(attributes, href)`: an `<svg class='icon'>` around a `<use>` of `href`, carrying every attribute, sized by `--size` (or `--width`/`--height`) and colored by `--color`, which fills it, so a stroked icon sets `fill: none` on it; it turns by `--rotate` (default `0deg`), and the directional sprites (`arrow.svg`, `chevron.svg`), which point right, take `icon--down`, `icon--left` or `icon--up`; `icon--rotate` eases between turns, skipped under reduced motion | |
| `number` | Number formatting |
| `truncate` | Text truncation |
| `json` | JSON display |
| `announcement` | Animated top-of-page container (`state.active`) built on a non-modal `overlay` in the page flow; slides its content in and collapses the space it held, with overlay's drag dismissal and background fill when pulled away from its top edge; the content and close control are the consumer's |
| `toaster` | `toaster(attributes)` returns `{ content, toast }`: place `content` on the page, and `toast(attributes, (state) => content)` queues into that toaster alone, so separate toasters can differ in placement and style. Placed with overlay's own placement modifiers and variables (`toaster--{n,ne,e,se,s,sw,w,nw}`, `--margin-*`, `--translate`, `--stack-peek`, `--stack-scale`); side stacks recede sideways like overlay's; collapsed it shows `limit` toasts (default 3) and an overflow card counting the rest (`overflow: (count) => content`, `toaster.overflow` attributes), and hovering fans all of them out. Content renders lazily with the toast's `state`: `state.active = false` dismisses it and changing `state.duration` keeps the time already spent; pass `state` to hold it from outside, `toast.dismiss()` clears the toaster. The timer is a CSS animation, exposed as `--progress` (0 to 1) and `--seconds`, that runs only on the front toast and stops while the stack is hovered. The toast is only the stacking container, so its surface is the consumer's class; it keeps a close button (`toast.close` attributes) around its content (`toast.content` attributes) |
| `progress` | Progress bar (`state.value`) with an optional label, percentage and a `status` line derived from the value; `progress.bar` lays `fills` side by side, each as wide as its `value`'s share against the others' (a number or a function), coloured with `progress-bar-fill--green` or `--red` and holding optional `content`; `progress.legend({ label, shares })` is that bar with each share (`{ color, label, text, value, onclick?, tone? }`) named under it, pointing at one in either fading the others in both, tuned by `.progress-legend`'s `--opacity-faded`; `progress.text` is a `progressbar` whose label fills with ink on a spring (`state.value`), with rolling digits and a drawn check on done |
| `heatmap` | Calendar of daily values that sweeps in by column; one `tooltip.shared` delegated across the cells renders each day through your `tooltip(day, index)` template (`describe(day)` names the cell), drag-to-scroll via `scrollbar.drag`, roving-tabindex grid keys and `heatmap.legend`; `heatmap--blue` |
| `relativeTime` | Self-updating `<time>` ("4 min ago") that wakes once per visible change and rolls its digits; full date in a `tooltip` on hover/focus; `state.now` pins the clock |
| `surfaceField` | Canvas field of dots and lines lit by the pointer that clears and bends around surfaces (rounded, circular or turned, read from their styles), carries a pannable `camera` as a parallax floor, draws `links` between surfaces as lit channels cut at their edges (a `strength` from 0 to 4, and moving links that share a `sequence` carry one wave through them in order), and sleeps when idle; `worker` takes the URL of `@esportsplus/ui/surface-field/worker` (Vite: `?worker&url`) to draw in an OffscreenCanvas worker. `surfaceField.surface` is a card carried by its body; a click selects it and shows a frame whose corners and edges resize it and whose knob turns it (`rotation`; arrow keys move, Alt+arrows resize, `[`/`]` turn), holding whatever content it is given (a press on a control, editable text or `data-grip='none'` works that instead of carrying the card; `label` names it), and with `ports` a link drawn from its right dot onto another surface reports it through `onlinking`/`onlink` | `surfaceField.surface` |

### Layout
| Component | Description |
|-----------|-------------|
| `scrollbar` | Spread `scrollbar(options)` on a scroller; it adds `--scrollbar` and one class per option. Scrollers scroll smoothly (instant under reduced motion) and contain overscroll, allowing clipped descendants to pass wheel input to their scroller. `--scrollbar-behavior` and `--scrollbar-overscroll` customize scrolling. All visible variants use arrowless custom bars in Chromium/WebKit: `--scrollbar-size` sets the thumb's resting width (default `6px`; `auto: true` uses the platform width), widening to `--scrollbar-size-hover` (default `--scrollbar-size` + `2px`, which is also the gutter width) while hovered or dragged; `--scrollbar-align` places that growth (default `0` hugs the window edge and grows toward the content, `0.5` grows both ways), and `--scrollbar-rail-color` paints the track (default `transparent`, also used natively elsewhere); and `--scrollbar-border-radius` rounds it (defaults to a third of `--scrollbar-size`, `3px` under `auto: true`; use `0px` for square corners). The thumb follows the token state system: `--scrollbar-color-default`, `--scrollbar-color-hover` and `--scrollbar-color-pressed` (default black `400`/`300`/`500`), or `color` such as `scrollbar({ color: 'blue' })`. `hidden: true` hides the bar and `hover: true` paints it only while hovered or focused; `snap: true` snaps children to center. Other browsers retain native rendering, with `--scrollbar-width` (default `thin`) accepting `auto`, `thin`, or `none`, the default color, and native thumb corners. `horizontal: true` scrolls x only; edge effects driven by scroll timelines, each edge reaching full strength once the content has scrolled the effect's size (`--scrollbar-fade-size`, `--scrollbar-blur-size`) past it, and running along x when combined with `horizontal` (`import { scrollbar } from '@esportsplus/ui/modifiers'`): `scrollbar({ fade: true })` leaves custom bars unfaded and adds a JS fallback only where timelines are unsupported; `fade: 'both'` scrolls both ways and fades each edge the content runs past, left and right as well as top and bottom, still leaving both bars unfaded and the bottom edge flush while there is no horizontal bar; `--scrollbar-fade-offset-start` starts the top edge's fade lower, past a sticky header left unfaded, and `--scrollbar-track-inset-start` starts the vertical bar below it; while `scrollbar({ blur: true })` inserts the sticky blur edges and adds the same fallback; a horizontal blur lays the scroller out as a flex row so the edges sit beside its content; `scrollbar({ drag })` adds mouse drag-to-scroll (`--scrollbar-drag`), along both axes for `true` or one for `'horizontal'` \| `'vertical'`, and combines with `blur` or `fade` (one edge effect per scroller); `scrollbar({ wheel: true })` (off by default) turns a mouse wheel's vertical turn into sideways scrolling while the content overflows sideways only, leaving trackpads, shift and ctrl to the browser, and the turn too once the content can go no further that way, and combines with `drag`, `blur` or `fade` |
| `card.scss` | Surface (background, radius, shadow and padding variables); `card-header` is a raised strip across the top of a card with no padding of its own, for a title and controls; `card--morph` makes it a shell that morphs between stacked `card-morph-layer`s inside a clipping `card-morph-viewport`: size it through `--morph-width`/`--morph-height`, each layer is a `frame frame--swap` (mark the shown one `--active`, set `--i` on the viewport and `--n` on each layer), `card--instant` snaps; `--morph-*` variables tune the motion |
| `frame.scss` | Sibling frames sharing one spot, the `--active` one shown: instant by default, `frame--slide` / `frame--scroll` move them like a horizontal / vertical track, `frame--swap` crossfades in place with a directional drift and blur (the `tooltip.shared` swap); shared by `command`, `tooltip.shared` and `card--morph`; `--frame-container` on the parent of moving frames lays them out |
| `overlay` | Native `<dialog>` driven by `state.active` (Esc and backdrop click close it), placed by `overlay--c` (default), an edge (`overlay--n`, `overlay--s`, `overlay--w`, `overlay--e`) or a corner (`overlay--ne`, `overlay--se`, `overlay--sw`, `overlay--nw`, which enter and drag off by their top or bottom edge); placements slide in from their side on the iOS drawer curve and square the corners they touch unless `overlay--floating`. Every overlay but a rail drags to dismiss (toward its edge, or downward when centered) past 25% or on a flick, rubber-bands inward and fades the backdrop with the drag; when its own content scrolls, touch drags only from `overlay.handle`; `drag: false` turns that off. `ondismiss(reason)` is asked before the overlay dismisses itself, by `'escape'`, `'outside'` (a backdrop click) or `'drag'`, and returning `false` keeps it open, a drag easing back home; a close through `state.active` isn't asked. Overlays opened over one another stack: each covered layer shrinks, dims and peeks out from under the one above (`--stack-scale`, `--stack-dim`, `--stack-peek`) and follows the top layer back as it is dragged away; an `overlay-page` direct child of `<body>` (or of a non-modal overlay's container) recedes the same way; `modal: false` opens without a backdrop, leaves the page interactive and sits in its positioned container; `flow: true` keeps it non-modal in the page layout, preserves focus, skips layer stacking, and collapses its parent row during vertical drag dismissal (used by `announcement`); `rail: true` keeps it open non-modal and widens it while a mouse hovers or keyboard focus is inside (or `state.active` is set) from `--width-closed` to `--max-width`, clipping rows rather than reflowing them. Motion: `overlay--fade`, `overlay--scale`, `overlay--slide` (rises a short way in as it fades, and sinks back out), `overlay--spring`, `overlay--alert`; backdrop: `overlay--glass` for glass over the default opaque black. `overlay.backdrop({ state })` is the same backdrop as an element, for toasters and tooltips, with `overlay-backdrop--glass` |
| `breadcrumb` | Path trail that folds middle segments into a `tooltip.menu` as space runs out, the rest sliding over as each one closes; `onnavigate` intercepts links; `separator: 'chevron' \| 'slash'` (default `'slash'`) |

### Utility
| Component | Description |
|-----------|-------------|
| `back` | Back navigation link |
| `root` | Global event coordination (`root.onclick`) |
| `template` | Template factory helper |

## Component Patterns

### Overlay popups

`overlay.popup({ state, target, popover })` returns attributes to spread on a
popup host. Dialog overlays and these popup attributes share the open/close
lifecycle, including waiting for finite exit animations and cancelling an old
close when reopened. Popup attributes handle outside pointer dismissal, Escape,
inert content, and template-managed event cleanup. `target` finds the animated
surface inside the host; `popover: true` opens it in the native top layer.
`dismissOn` closes on matching content clicks after their handlers run.

Tooltip variants and select menus use this lifecycle while retaining their
placement, hover delays, menu keys, and existing styles. Add `--select-menu` to
a tooltip host to use the select-menu surface, options, checkmarks, and trigger
styles. On `tooltip.menu`, it also aligns the checked or selected option over
the trigger and grows from the field, recalculating when the selection changes.
Use `tooltip-select-menu-trigger`, `tooltip-select-menu-value`, and
`tooltip-select-menu-option-label` for the measured parts; the tooltip examples
include a font picker using this modifier.

### Frame

Import `@esportsplus/ui/frame.scss`. Give sibling elements the `.frame` class
and mark the shown one `.--active`; without a modifier the switch is instant.
Set `--n`, its own index, on each frame and `--i`, the active index (`0`, `1`,
`2`, …), once on the parent. The modifiers animate the switch, stacking the
frames in one grid cell so the tallest sets the height; give their parent the
`.--frame-container` class, which makes it that grid. It is a single-class rule,
so a parent that needs its own `display` sets it with a more specific rule:

- `.frame--slide` / `.frame--scroll` move the frames together like a
  horizontal / vertical track.
- `.frame--swap` crossfades in place, like `tooltip.shared` content: a waiting
  frame sits one `--shift` off to its side, faded and blurred, so the
  incoming frame drifts in while the outgoing one carries on out the other way.
  Frames without an index set the direction themselves through `--translate-x` /
  `--translate-y` and mark the outgoing frame `frame--swap-leaving`.
  `--transition-duration`, `--fade-duration` and `--blur` tune it; the outgoing
  frame takes `--fade-duration` throughout.

```html
<div class="--frame-container" style="overflow: hidden; --i: 1;">
    <div class="frame frame--swap" style="--n: 0;" inert>First frame</div>
    <div class="frame frame--swap --active" style="--n: 1;">Second frame</div>
</div>
```

Moving frames need a clipping parent. Keep inactive frames `inert` and update
tab/panel ARIA attributes alongside the active class. `--scrollbar` thumbs clear
on inactive frames, and on the incoming frame while it carries `.frame--moving` (set
it on the frame's `translate` transitionrun, clear it on its
transitionend/transitioncancel). The docs include reactive switching examples.

### Sortable

`sortable(items, template, options)` renders a `ReactiveArray` and lets its
items be dragged: spread `attributes` on the container and render the items
inside it with `render()`. Each item renders one element and spreads the
attributes its template is handed on it; they own its `onpointerdown`. A control
inside an item with an `onpointerdown` of its own keeps its presses, and an item
of a list nested in another's drags in its own list alone.

A dragged item stays in its list as its own placeholder (`.sortable-item--held`:
its contents fade out behind a dashed outline) and moves through the list as the
pointer does, sorting `items` live so it keeps its node; the siblings slide
around it. A copy follows the pointer from the top layer, swinging with the
drag's momentum and pivoting on the grab point, then lands on the item. The copy
renders the `drag` template when given one, the item's own template otherwise;
anything with `.sortable-overlay` inside it shows only in the copy. `onsort`
receives the move once the item has landed.

```typescript
let tools = new ReactiveArray([{ label: 'Reload' }, { label: 'Share' }]),
    list = sortable(tools, (tool, attributes) => html`<button ${attributes}>…<span class='sortable-overlay'>${tool.label}</span></button>`, {
        // Optional: a different look while it is carried.
        drag: (tool) => html`<div class='toolbar-chip'>${tool.label}</div>`,
        handle: '.grip',
        onsort: (tool, from, to) => {}
    });

html`
    <div class='toolbar sortable--bouncy sortable--jiggle' ${list.attributes}>
        ${list.render()}
    </div>
`;
```

Give several lists the same `group` to let items move between them. The item
follows the pointer into whichever list it is over, and the `onsort` of the list
the drag started in receives both arrays. A move between lists splices the item
out of one and into the other as it happens, which renders it afresh and
disposes a reactive object moved that way:

```typescript
let options = { group: 'board', onsort: (item, from, to, source, target) => {} },
    todo = sortable(todoItems, card, options),
    done = sortable(doneItems, card, options);

html`
    <ul ${todo.attributes}>${todo.render()}</ul>
    <ul ${done.attributes}>${done.render()}</ul>
`;
```

Combine up to one modifier of each kind:

- Swing (movement-driven): `bouncy`, `damped`, `floppy`, `heavy`, `rigid`, `snappy`, `subtle`, `wobbly`;
  or tune `--swing-angle`, `--swing-damping`, `--swing-stiffness`, `--swing-strength`.
- Animation (while held): `breathe`, `drift`, `float`, `heartbeat`, `jelly`, `jiggle`, `orbit`, `pop`,
  `settle`, `shimmy`, `sway`, `tremble`, `wiggle`; or set `--drag-animation`.

The DOM is reordered directly; reactive lists should update their data in `onsort`.

### Factory Pattern

Components use `template.factory()` supporting flexible call signatures:

```typescript
// No arguments
component()

// Attributes only
component({ class: 'custom' })

// Content only
component(html`<span>Content</span>`)

// Both
component({ class: 'custom' }, html`<span>Content</span>`)
```

### Reactive State

Components can accept and return reactive state:

```typescript
import { reactive } from '@esportsplus/frontend';

let state = reactive({ active: false });

accordion({ state }, () => html`
  ${() => state.active ? 'Open' : 'Closed'}
`);
```

### Form Integration

```typescript
form.action({
  action: async ({ input, response }) => {
    // input: parsed FormData with dot-notation support
    // response: error handling utilities
    return { errors: [] };
  }
}, content);

// Input with error state
form.input(element, { error: 'Required field' });
```

## Styling

### CSS Layers

Styles are organized into layers for proper cascade:

```
@layer normalize
@layer components
@layer modifiers
```

### Importing Styles

```scss
// All component styles
@use '@esportsplus/ui/*.scss';

// Specific component
@use '@esportsplus/ui/button.scss';

// One family of placeholders, to extend
@use '@esportsplus/ui/css-utilities/flex.scss';

// Design tokens
@use '@esportsplus/ui/tokens.scss';

// Theme
@use '@esportsplus/ui/theme.scss';
```

### Icons

The icons the components use are exported from `@esportsplus/ui/svg/*.svg`, so a site can match them:

```typescript
import check from '@esportsplus/ui/svg/check.svg';
import { icon } from '@esportsplus/ui';

icon({ class: 'my-check' }, check);
```

Like the components' own SVG imports, these resolve to sprite symbol ids through `@esportsplus/vite`'s svg
plugin. `check.svg` carries no stroke styling, so set `fill: none` and a `stroke` on the rendered `svg`.

### Design Tokens

Located in `tokens.scss`:

- **Colors**: `--color-{name}` (black, blue, green, grey, purple, red, white, yellow), each written once and weighted at the root as `--color-{name}-{300|400|500}`: 400 itself, 300 and 500 the mode's `color` weight (in `$themes` `weights`) lightness points lighter and darker
- **Theme colors**: `--color-surface`, `--color-primary-{300|400|500}` and `--color-text-{300|400|500}`, the only colors that change with the mode, declared by the theme stylesheet (see Theming)
- **Sizing**: `--size-{300-800}` (12px-80px)
- **Spacing**: `--spacing-{0-600}`
- **Border**: `--border-radius-{100-900}`, `--border-width-{100-700}`
- **Blur**: `--blur-{300|400|500}` (2px, 4px, 8px)
- **Typography**: `--font-size-*`, `--font-weight-*`; line height adjusts automatically to each element's font size.

### Modifiers

Modifiers add behavior to existing elements, so each is used through its script, which loads its styles and sets up
what its `--*` classes need: `scrollbar` (`--scrollbar*`) and `glass()`, spread as attributes. `--surface` and
`--surface-root` (see Theming) are classes alone; `theme` and every component that renders one load their styles.
`--text-numeric` and `--text-truncate` are the text utilities of those names as classes, loaded with
`@esportsplus/ui/modifiers/text.scss`.

```typescript
import { glass, scrollbar } from '@esportsplus/ui/modifiers';
```

### CSS Utilities

Layout, color, text, surface, font and loading styles are Sass placeholders, extended on your own selectors. Each
family is its own stylesheet, used where it is extended, so a stylesheet only emits what it extends:

```scss
@use '@esportsplus/ui/css-utilities/background.scss';
@use '@esportsplus/ui/css-utilities/flex.scss';
@use '@esportsplus/ui/css-utilities/text.scss';

.toolbar {
    @extend %background-surface, %flex-vertical;
}

.headline {
    @extend %text-gradient;
}
```

- **absolute**, **anchor**, **layer** and **reset**: positioning, overlay placement and resets.
- **background**, **border**, **box-shadow** and **color**: the `%*-state` placeholders, whose `-default`, `-hover`,
  `-pressed` and `-active` variables drive every state, and `%*-{color}` for `primary`, `text` and each palette color,
  plus `-default` and `-surface`.
- **flex**: `%flex-{center|column|end|fill|fixed|horizontal|row|start|vertical}`; set `--gap-horizontal` and
  `--gap-vertical` to space children.
- **text**: `%text`, `%text-crop` (`-top`, `-bottom`, `-first-child`, `-last-child`), `%text-gradient`,
  `%text-line-shadow`, `%text-shiny` and `%text-truncate`.
- **font/geist**, **font/montserrat**: see Fonts.
- **drag**, **hidden**, **icon**, **inline** and **skeleton** (painted from `--from` to `--to`).

Sass functions and mixins (`css-variables`, list, map and string helpers) stay in
`@esportsplus/ui/shared.scss`.

### Component Variables

Each component exposes CSS custom properties:

```scss
.ui-button {
  --background: var(--color-blue-400);
  --color: var(--color-white-400);
  --border-radius: var(--border-radius-300);
  --padding-horizontal: 16px;
  --padding-vertical: 8px;
}
```

## Theming

```typescript
import theme from '@esportsplus/ui/theme';

let mode = theme({ fallback: 'dark', store });

mode.set('light'); // 'dark' | 'light' | 'system'
```

`fallback` (default `'system'`) is the mode shown until the user picks one; `store` keeps their pick across reloads.
Picking the fallback clears the stored pick, so the page follows the site's default again.

`theme.scss` declares the only colors that change with the mode once on `:root`, as a `light-dark()` of their light and
dark values: `--color-surface` (the page, a 99% neutral in light and `black-400` in dark), `--color-primary-*` (its
opposite, `black-*` in light and `white-*` in dark), `--color-text` (text, one color, which is `--color-text-400`;
`--color-text-300` and `-500` derive from it in CSS, each holding the mode's `text` weight, a contrast ratio in `$themes` `weights`, against it, so
setting `--color-text` on `:root` moves all three). It also sets `--background`, `--color` and `color-scheme: light dark`, so with no script at all the page
follows the operating system.

`light-dark()` picks its side where a color is used, by that element's `color-scheme`. `data-theme="light"` or
`data-theme="dark"` pins it: the theme always writes the mode showing to `<html>`, and under `'system'` that is the operating system's, updated as it changes. Any element
can carry the attribute to render its subtree in the other mode. Text and shadows follow the mode on their own; for
anything else, wrap two palette colors in `light-dark()`, such as
`light-dark(var(--color-white-300), var(--color-black-300))` for a surface. A palette token alone stays constant.

Layers (cards, popovers, menus, dialogs, buttons) are surfaces: each counts a level above whatever it sits in, through
the `--surface-level` custom property, and reads its colors from that level instead of naming one. A surface reads its
parent's level with a container style query, so it counts up even set directly inside another surface; levels stop at 6.
Its tokens follow the state names components use, `default`, `hover`, `active` and `pressed`:
`--surface-background-*` steps the default from `--color-surface` by the lightness points in each mode's `$themes`
`surface` map, raised levels lighter and lowered ones darker (in light mode raised levels climb to white, leaving further
elevation to the shadow), then moves it for each state, active and hover lighter and pressed darker in both modes;
`--surface-border-*` moves the matching `--surface-background-*` by the mode's `border` step, darker in light and
lighter in dark, for lines, rings and small marks; and `--surface-shadow-*` is the
shadow at the layer's weight, a step on Tailwind v4's `shadow-2xs` to `shadow-2xl` ladder (1 to 7), moved in each state by
the levels that state moves the background: heavier on hover and active, lighter when pressed. The weight follows the level (layers moved up cast their new level's, the rest 0, dialogs 7),
worked out in the browser from `--surface-weight`; set `--surface-shadow-weight` on a surface to pick another step. A shadow takes the color of what it falls
on, that background deepened in its own hue, at the mode's shadow `opacity`; `--surface-shadow-color` is that color, for component shadows and scrims, which scale
its alpha to the share they need (`oklch(from var(--surface-shadow-color) l c h / calc(alpha * 2))`). `--surface-primary-{state}` is a
primary fill on a layer, the mode's `primary` levels below it in light and above it in dark, its states stepped from it as
the layer's own are; `%border-surface-primary` edges it. A quiet fill, such as a track
or an inline code chip, is a surface of its own a level below what holds it. Dialogs reset the stack to level 0 wherever they open. Another level is never a color to paint: an
element reaches it with the `--surface` class, at its parent's level, and `--surface-step` in its styles moves it any
whole number of levels up or down, per state or theme as needed (`--surface-step: 1` raises it, `-1` lowers it);
`--surface-root` starts a fresh stack at level 0, moved by its step. Both are written once, in the modifier's stylesheet,
in the `modifiers` layer, so a component sets `--surface-step` and `--surface-shadow-weight` rather than
`--surface-level`, which only unlayered styles can pin. Whatever sits in a surface reads its states from the level it
shows; only a layer moved up casts a shadow. Neither class paints: set
`background`/`box-shadow` from `--surface-background-default`/`--surface-shadow-default`, or extend
`%background-surface`, `%border-surface` and `%box-shadow-surface` with their state placeholders for fills that step with
the state; `%box-shadow-surface` belongs on a surface, since any other element would show the shadow of the surface it
sits in. A primary fill is painted by `%background-surface-primary` and `%border-surface-primary`, and casts a shadow as
a surface does, by `--surface` with `--surface-step: 1` and `%box-shadow-surface`. Style queries on custom
properties need Chrome and Edge 111, Safari 18 or Firefox 151; elsewhere every surface keeps its parent's level. The
ladder and shadows live in each mode's `surface` map in `$themes` (`tokens/scss/color.scss`), with `shadow` holding its
`depth` and `opacity`; the Tailwind shadow ladder itself sits with the modifier's functions (`modifiers/surface/scss/functions.scss`).

Components rendered by script add `--surface` themselves. Markup you write needs it beside the class wherever that
element is a surface: `button`, `card`, `card-header` and `group--surface`. A `highlight` takes `surface: true` instead,
which declares the surface on the box holding its layers, so the layers don't resolve it again on every frame they glide.

Ready-made pickers drive the same instance:

```typescript
import { theme } from '@esportsplus/ui/components';

theme.toggle({ mode });                   // select.expand of the three choices' icons, opening on hover; closes on a pick,
                                          // a click outside, Escape or the pointer leaving
theme.cards({ mode });                    // miniature page previews
theme.swatches({ mode });                 // round swatches
```

## Build

```bash
pnpm build         # Full build (SCSS + TypeScript)
pnpm build:vite    # SCSS compilation only
pnpm build:ts      # TypeScript compilation only
```

### Output Structure

```
build/
├── components/
│   ├── {component}/
│   │   ├── index.js
│   │   ├── index.d.ts
│   │   └── scss/index.scss
│   └── index.js
├── modifiers/
│   └── {modifier}/
│       ├── index.js
│       ├── index.d.ts
│       └── scss/index.scss
└── css-utilities/
    └── font/          # Geist Mono, which components that set code bring with them
```

## Fonts

Use the font's stylesheet and extend one of its family placeholders on `html` or `body`:

```scss
@use '@esportsplus/ui/css-utilities/font/montserrat.scss';

body {
    @extend %font-montserrat-uniwidth;
}
```

`@esportsplus/ui/css-utilities/font/geist.scss` includes Geist Sans and Geist Mono, extended as `%font-geist` and
`%font-geist-mono`. Each `-uniwidth` placeholder is its family plus tracking that tightens as the weight rises, so a
label changing weight keeps its width, as a uniwidth font's would; extend it in place of the family, not beside it.

Family placeholders define `--font-family` and their `--font-weight-*` token maps.
Components consume these variables through their own `font-family` and
`font-weight` declarations. A family extended on a nested element overrides the inherited tokens.
The root component no longer chooses Montserrat automatically, and there is no
fallback: the app sets its family. Components that set code and figures in
monospace (the editors, `cc`, the color picker, the usage meter, inline edit and
normalize's `code`/`pre`) load Geist Mono themselves by extending
`%font-geist-mono`, whatever family the page uses.

Fonts are bundled as local assets for the consuming app to serve; no runtime CDN
is required. Geist Sans and Geist Mono include variable weights 100–900 in normal
and italic styles. The previous `@esportsplus/ui/fonts` entry point has been removed.

## TypeScript

Full type safety with zero `any` types:

```typescript
import type { Attributes } from '@esportsplus/frontend';

// Components are generic
template.factory<A extends Attributes, C>(fn);

// State types are explicit
type State = {
  active: boolean;
  error: string;
};
```

## Performance

- **Compile-time transforms**: Template expressions optimized at build
- **Tree-shakeable**: Import only what you use
- **WeakMap caching**: Memoized formatters and icons
- **Object pooling**: Reused queue structures
- **RAF batching**: Coalesced DOM updates
- **CSS layers**: Efficient cascade resolution

## Credits

Many interaction designs (carousels, pickers, text effects and more) are ported from
[ui-lab](https://github.com/xevrion/ui-lab) by Yash Bavadiya, MIT licensed, © 2026 Yash Bavadiya.

## License

MIT
