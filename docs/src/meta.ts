type Meta = {
    description: string;
    // Display name, for slugs that don't read right capitalized (e.g. acronyms).
    label?: string;
};


const meta: Record<string, Meta> = {
    accordion: {
        description: 'Vertically stacked, collapsible panels for revealing sections of content on demand.'
    },
    announcement: {
        description: 'Animated container that slides announcement content in from the top and folds its space away when state.active turns off.'
    },
    breadcrumb: {
        description: 'Path trail that folds middle segments into a menu as space runs out, sliding the rest to close the gap.'
    },
    button: {
        description: 'Trigger actions with color and modifier variants, plus a copy button, state-keyed faces, and an async morph with your own content or a ready-made save that morphs into a spinner, confirms with a check, and shakes on failure.'
    },
    capslock: {
        description: 'Keycap warning that fades in beside "Caps Lock is on" while the lock is engaged, read from any key or pointer event on the page.',
        label: 'Caps Lock'
    },
    card: {
        description: 'Rounded surface that groups related content and actions, plus cards that morph into a detail dialog and fly back into their slot.'
    },
    change: {
        description: 'Percentage change with a caret that points up or turns down, coloured to match.'
    },
    'chat-minimap': {
        description: 'A rail of lines mapping a conversation, one per turn: the hovered line swells its neighbours, a card previews the turn, the turns in view stay lit as the thread scrolls, and the rail grows with the chat.',
        label: 'Chat Minimap'
    },
    checkbox: {
        description: 'Binary selection control, plus checklist groups with a select-all header that goes mixed and Shift-click range selection.'
    },
    'color-picker': {
        description: 'Saturation pad, hue and opacity sliders, a hex field, and a recent-colors row that reorders as you commit, or a compact pad with upright rails under an hsl readout.'
    },
    command: {
        description: 'Keyboard-first ⌘K command palette with fuzzy search, highlighted matches, grouped results, and arrow-key navigation.'
    },
    container: {
        description: 'Width-constrained wrapper that centers content within the page.'
    },
    counter: {
        description: 'Animated number display with currency and formatting support.'
    },
    editor: {
        description: 'Code, markdown, file tree, workspace and diff editing in one family. editor.code edits source with syntax colors, undo and redo, find and replace, multiple and rectangular selections, folding, wrap, a minimap and language services; editor.markdown edits rendered markdown directly; editor.tree is a collapsible, virtualized file tree with git and problem decorations, drag and drop and desktop import and export; editor.workspace adds an explorer, tabs and quick open; editor.viewer shows source read-only; and editor.diffs compares two texts side by side or unified, with editor.diffs.merge for three-way merges.',
        label: 'Editor'
    },
    error: {
        description: 'An error set under its control: it takes no room until it opens, sliding what follows down, and swaps with the field description when there is one.'
    },
    filter: {
        description: 'Headless filter controller: bring your own triggers and layout, and matching items shift, scale, and fade into place.'
    },
    frame: {
        description: 'Sibling frames sharing one spot, one shown at a time: instant, horizontal slide, vertical scroll, or an in-place swap that drifts in from its side (the tooltip.shared swap), shareable by any component.'
    },
    grid: {
        description: 'Responsive auto-fit grid for arranging children.'
    },
    heatmap: {
        description: 'Calendar heatmap of daily values that sweeps in by column, with a templated floating tooltip, drag-to-scroll and arrow-key grid navigation.'
    },
    highlight: {
        description: 'Hover highlight that glides behind sibling items and rests on the active one, as a fill or a border along one edge that can stretch toward the next item, alone or riding a rail.'
    },
    icon: {
        description: 'Sprite-backed SVG icon with accessible sizing.'
    },
    image: {
        description: 'Image previews with rounded framing, overlapping stacks, and status indicators, plus lazyloaded images that fade their placeholder out over the decoded full image.'
    },
    'inline-edit': {
        description: 'Click-to-edit text that swaps to a field in place, saving on Enter or blur and cancelling on Escape.'
    },
    input: {
        description: 'Single-line text field with focus and validation states, a chip field that turns typed or pasted text into tags, and a numeric field whose label scrubs the value on drag.'
    },
    json: {
        description: 'Structured JSON viewer with download support.'
    },
    kv: {
        description: 'One key and its value: stacked, each line held to its capitals so spacing and centring are exact, or on one line joined by a leader. The key gives way to the value, trimming with an ellipsis, and shows its hint or, cut short, its own text in the shared hint of whatever holds it; the key and the value take attributes of their own.'
    },
    launcher: {
        description: 'A button that grows into a panel of tiles to launch from, with an optional search, keyboard navigation and an A to Z rail; its tiles drag out to any list sharing its sortable group, such as a row of quick links, and back.'
    },
    link: {
        description: 'Inline and block navigation links with hover states.'
    },
    loading: {
        description: 'Border-based loading indicator for surfaces.'
    },
    marquee: {
        description: 'Infinitely scrolling logo strip that eases to a stop on hover or focus, and can speed up and reverse with the page scroll.'
    },
    nav: {
        description: 'Navigation trees that mark the active link with a gliding highlight, a full-width background, a rail down their edge or both, an on-this-page table of contents, and a scroll spy that marks the section in view.'
    },
    notification: {
        description: 'Unread bubble with a rolling counter, optionally mounted on a bell that swings on new notifications.'
    },
    number: {
        description: 'Locale-aware number formatting helper.'
    },
    overlay: {
        description: 'Native dialog that centers or docks to any edge, covering modals, sheets, and drawers; every one drags to dismiss, and stacked ones push back the layers beneath them.'
    },
    page: {
        description: 'Vertical page scaffold with title, suptitle, and subtitle slots.'
    },
    pagination: {
        description: 'Numbered page navigation that folds overflow into ellipses. Previous and next links come as large cards or compact arrow buttons, each nudging its arrow the way it points.'
    },
    player: {
        description: 'Video player with seeking, volume, speed, captions and full screen over the video, a queue to go through, and timestamps beneath it that play from there, all readable and writable through one reactive state.'
    },
    progress: {
        description: 'Progress bar with an optional label, percentage, and a status line derived from the value, a bar of fills each as wide as its share, plus progress shown in the label itself: ink fills the letters, digits roll, and a drawn check lands when done.'
    },
    radio: {
        description: 'Single-choice selection from a grouped set of options.'
    },
    range: {
        description: 'Slider input for choosing a value along a track, plus single and dual-thumb range filters with editable values, a ghost preview, and optional min/max fields. Add range--slider (range-filter--slider on a filter) for a compact track and thumb style; orientation: vertical supports vertical single and dual thumbs.'
    },
    'relative-time': {
        description: 'Self-updating "5 min ago" time element that rolls its digits as they change, with the full date on hover.'
    },
    scrollbar: {
        description: 'Native scrollbar styling with thin, token-driven colors, plus edge fades and blurs that track the scroll position.'
    },
    search: {
        description: 'Search field with a magnifier and shortcut keycaps floating over it, and a button dressed the same way for opening a search that lives elsewhere, such as a command palette.'
    },
    select: {
        description: 'Custom dropdown for choosing from a list of options, plus a macOS-style listbox that opens with the selected option over the trigger, with typeahead and hover scrolling.'
    },
    'shortcut-recorder': {
        description: 'Records a keyboard shortcut from the keys you hold, rejecting combinations already in use.'
    },
    sortable: {
        description: 'Drag-and-drop reordering of a reactive list\'s items, within one list or across a group.'
    },
    story: {
        description: 'Auto-advancing stories of any content with segmented progress bars over the card or floating beneath it, optionally as dots whose active pill counts down, tap or drag to navigate, and press-and-hold to pause.'
    },
    'surface-field': {
        description: 'Canvas field of dots and lines lit by the pointer, rippling on press and bending around draggable, resizable surfaces of any shape holding any content, with links drawn through the field, a camera it follows as a parallax floor, and an optional worker to draw in (Surface Field).'
    },
    switch: {
        description: 'Toggle control for binary on and off settings, plus switch groups with a select-all header and Shift-click ranges.'
    },
    textarea: {
        description: 'Multi-line text field for longer form input.'
    },
    theme: {
        description: 'Ready-made controls for choosing light, dark or system: a toggle that morphs into a row of every choice, preview cards and swatches, each driving one theme instance.'
    },
    toast: {
        description: 'Independent toasters that stack your content: a close button, swipe-to-dismiss, a capped stack that fans out on hover, and a CSS clock that runs only on the front toast.'
    },
    toggle: {
        description: 'Button that shows both of its options with a separator between, lights the chosen one and switches to the other on a click.'
    },
    toolbar: {
        description: 'A bar of flat buttons and dividers the consumer defines, sortable by drag, that can morph into a launcher of more buttons; as a dock, its buttons launch apps with a hop and a running dot, and a button thrown off it goes back to the drawer.'
    },
    tooltip: {
        description: 'Contextual popover for hints, menus, and hover details, including one shared tooltip that glides between the triggers bound to it, down to a navigation bar of dropdown panels.'
    },
    truncate: {
        description: 'Single-line text truncation with an ellipsis.'
    },
    typewriter: {
        description: 'Sequenced typing animation for headline text, plus a headline word that gets selected and typed over with a human rhythm, like a person editing a text field, and a rotating word whose shared letters glide into place while the rest blur out and in.'
    }
};


export { meta };
