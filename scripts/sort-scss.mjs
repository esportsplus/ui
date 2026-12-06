#!/usr/bin/env node
import * as NodeFSP from "node:fs/promises";
import { realpathSync } from "node:fs";
import * as NodePath from "node:path";
import { fileURLToPath } from "node:url";
import scss from "postcss-scss";

const help = `Usage: node sort-scss.mjs --check|--write <file.scss|directory>...

Alphabetize sibling selectors and declaration properties recursively.
Group sibling .prefix-* classes into .prefix { &-* { ... } } blocks.
Move declaration-only @media, then @include tokens.state(...), ahead of the first &-* / &--* sibling rule.
Sort grouped rules (&-a, &-b / &:hover, &[open]) after &--* modifiers and ahead of the first single &-* rule.
Siblings setting one property on one element to different values keep their order, as does a block
that would pass one; elements are compared without pseudo classes, attributes, modifiers or compounded
classes. Sorting may still change Sass evaluation behavior.
At-rules, Sass assignments, and interpolated names remain ordering boundaries.
Duplicate properties retain their relative order. Keyframe steps stay in place.
Directories are recursive; .git and node_modules are excluded.
Exit codes: 0 = success, 1 = unsorted (--check), 2 = invalid input or I/O error.
`;

function compare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

// `&` or `&-element`, then any pseudo classes, pseudo elements and attributes: the parts of a grouped
// rule that moves ahead of the single element rules.
const GROUPED_PART = /^&(?:-(?!-)[\w-]*)?(?::{1,2}[\w-]+(?:\([^()]*\))?|\[[^\]]*\])*$/;

// A grouped rule (`&-link, &-trigger`, `&:hover, &[aria-expanded='true']`) keys between the `&--modifier` rules and the first single
// `&-element` rule; '-' sorts below every name character, and U+FFFF above anything after `&--`.
function selectorKey(selector) {
  const text = selector.trim();
  const parts = text.split(",");
  return parts.length > 1 && parts.every((part) => GROUPED_PART.test(part.trim())) ? "&--￿" + text : text;
}

// The element a selector lands on, relative to its block's `&`: pseudo classes, attributes, `&--modifier`
// and `.x--modifier` suffixes and compounded classes dropped, so `&:hover`, `&.--active`, `&--slider.group`
// and `:where([data-theme]) &` all key as `&`.
function elementKey(selector) {
  let text = selector.replace(/::([\w-]+)/g, "\u0000$1");
  for (let previous; previous !== text; ) {
    previous = text;
    text = text.replace(/:[\w-]+\((?:[^()]|\([^()]*\))*\)/g, "");
  }
  text = text.replace(/:[\w-]+/g, "").replace(/\[[^\]]*\]/g, "");
  return text.trim().split(/\s*[>+~\s]\s*/).map((compound) => {
    const head = /^(?:&[\w-]*|\.[\w-]+|[a-zA-Z*][\w-]*)?/.exec(compound)[0].replace(/(?<=[\w&])--[\w-]*$/, "");
    const pseudo = /\u0000([\w-]+)/.exec(compound);
    return head + (pseudo ? "::" + pseudo[1] : "");
  }).filter(Boolean).join(" ");
}

// A selector's specificity as one number, `&` adding nothing, since every sibling shares it.
function specificity(selector) {
  let nested = 0;
  const text = selector
    .replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "")
    .replace(/:(?:has|is|not)\(((?:[^()]|\([^()]*\))*)\)/g, (_, list) => {
      nested += Math.max(...list.split(/,(?![^()]*\))/).map(specificity));
      return "";
    });
  const ids = (text.match(/#[\w-]+/g) ?? []).length;
  const classes = (text.match(/\.[\w-]+|\[[^\]]*\]|(?<!:):[\w-]+(?:\([^()]*\))?/g) ?? []).length;
  const types = (text.match(/(?:^|[\s>+~])[a-zA-Z][\w-]*|::[\w-]+/g) ?? []).length;
  return nested + ids * 1e6 + classes * 1e3 + types;
}

// The selectors `@include tokens.state(...)` writes, as src/tokens/scss/state.scss defines them.
const STATE_SELECTORS = {
  active: "&.--active",
  default: "&:not(.--active):not(:hover, .--hover)",
  disabled: "&.--disabled",
  enabled: "&:not(.--disabled)",
  hover: "&:not(.--active):is(:hover, .--hover)",
  inactive: "&:not(.--active)",
  pressed: "&:not(.--active):is(:active, .--pressed)",
};

// What a statement sets, as element/specificity/property/value facts. A mixin other than `tokens.state` may
// set anything.
function factsOf(node, path = "&", facts = []) {
  const nest = (parts) => {
    for (const part of parts) {
      const resolved = part.includes("&") ? part.replaceAll("&", path) : `${path} ${part}`;
      for (const child of node.nodes ?? []) factsOf(child, resolved, facts);
    }
  };
  if (node.type === "decl") {
    facts.push({ key: elementKey(path), prop: node.prop, specificity: specificity(path), value: node.value });
  }
  else if (node.type === "rule") {
    nest(node.selectors);
  }
  else if (node.type === "atrule" && node.name === "include" && /^tokens\.state\s*\(/.test(node.params)) {
    const names = /\(([^)]*)\)/.exec(node.params)?.[1].match(/[\w-]+/g) ?? [];
    nest(names.map((name) => STATE_SELECTORS[name] ?? "&"));
  }
  else if (node.type === "atrule") {
    if (node.name === "include") {
      facts.push({ key: elementKey(path), prop: "*", specificity: specificity(path), value: node.params });
    }
    for (const child of node.nodes ?? []) factsOf(child, path, facts);
  }
  return facts;
}

// Whether swapping two siblings could change a value: both set one property on one element at one
// specificity, differently.
function conflicts(left, right) {
  return left.some((a) => right.some((b) => a.key === b.key && a.specificity === b.specificity
    && (a.prop === "*" || b.prop === "*" || (a.prop === b.prop && a.value !== b.value))));
}

// Sorted by key, except that siblings in conflict keep their order.
function sortUnits(units, key) {
  const facts = units.map((unit) => factsOf(unit.node));
  const left = units.map((_, index) => index);
  const sorted = [];
  while (left.length) {
    const ready = left.filter((index) => !left.some((other) => other < index && conflicts(facts[other], facts[index])));
    ready.sort((a, b) => compare(key(units[a]), key(units[b])) || a - b);
    sorted.push(units[ready[0]]);
    left.splice(left.indexOf(ready[0]), 1);
  }
  return sorted;
}

function sortableKind(node, keyframes) {
  if (node.type === "decl" && !node.prop.includes("$") && !node.prop.includes("#{")) {
    return "decl";
  }
  if (node.type === "rule" && !keyframes && !node.selector.includes("#{")) {
    return "rule";
  }
  return null;
}

function unitsFor(nodes) {
  const units = [];
  let comments = [];
  for (const node of nodes) {
    if (node.type === "comment") {
      const previous = units.at(-1);
      if (previous && comments.length === 0 && !/[\r\n]/.test(node.raws.before ?? "")) {
        previous.nodes.push(node);
      } else {
        comments.push(node);
      }
    } else {
      units.push({ node, nodes: [...comments, node] });
      comments = [];
    }
  }
  if (comments.length) units.push({ node: null, nodes: comments });
  return units;
}

function sortContainer(container) {
  if (!container.nodes) return;
  for (const node of container.nodes) sortContainer(node);
  const keyframes = container.type === "atrule" && /(?:^|-)keyframes$/i.test(container.name);
  const units = unitsFor(container.nodes);
  let changed = false;
  for (let start = 0; start < units.length; ) {
    const kind = units[start].node && sortableKind(units[start].node, keyframes);
    if (!kind) {
      start++;
      continue;
    }
    let end = start + 1;
    while (
      end < units.length &&
      units[end].node &&
      sortableKind(units[end].node, keyframes) === kind
    )
      end++;
    const original = units.slice(start, end);
    const sorted = kind === "decl"
      ? original.toSorted((a, b) => compare(a.node.prop, b.node.prop))
      : sortUnits(original, (unit) => selectorKey(unit.node.selector));
    if (sorted.some((unit, index) => unit !== original[index])) {
      // Keep spacing at each position while moving comments with their owner.
      const spacing = original.map((unit) => unit.nodes[0].raws.before);
      sorted.forEach((unit, index) => {
        unit.nodes[0].raws.before = spacing[index];
      });
      units.splice(start, end - start, ...sorted);
      changed = true;
    }
    start = end;
  }
  if (changed) {
    container.removeAll();
    for (const unit of units) container.append(unit.nodes);
    // Moving a // comment must not comment out the next statement or closing brace.
    for (let index = 1; index < container.nodes.length; index++) {
      const previous = container.nodes[index - 1];
      const node = container.nodes[index];
      if (
        previous.type === "comment" &&
        previous.raws.inline &&
        !/[\r\n]/.test(node.raws.before ?? "")
      ) {
        node.raws.before = "\n" + (node.raws.before ?? "");
      }
    }
    if (
      container.last?.type === "comment" &&
      container.last.raws.inline &&
      !/[\r\n]/.test(container.raws.after ?? "")
    ) {
      container.raws.after = "\n" + (container.raws.after ?? "");
    }
  }
}

// A block's own `@media` (declarations only) and then its `@include tokens.state(...)` belong after
// its declarations and pseudo rules, before any `&--modifier` / `&-element` rule. `@media` wrapping
// nested selectors (`@media (hover: hover) { &:hover {} }`) is a relational rule and stays put.
function hoistBlockAtRules(container, newline) {
  if (!container.nodes) return;
  for (const node of container.nodes) hoistBlockAtRules(node, newline);

  const units = unitsFor(container.nodes);
  const isMedia = (unit) => unit.node?.type === "atrule" && unit.node.name === "media"
    && unit.node.nodes?.some((child) => child.type === "decl")
    && unit.node.nodes.every((child) => child.type === "decl" || child.type === "comment");
  const isState = (unit) => unit.node?.type === "atrule" && unit.node.name === "include"
    && /^tokens\.state\s*\(/.test(unit.node.params);
  const anchor = units.findIndex((unit) => unit.node?.type === "rule"
    && /^&-/.test(unit.node.selector.trim()));
  // One that would pass a sibling setting the same property on the same element stays put, so the cascade holds.
  const blocked = (unit) => anchor !== -1 && units.slice(anchor, units.indexOf(unit))
    .some((other) => other.node && conflicts(factsOf(other.node), factsOf(unit.node)));
  const original = units.filter((unit) => (isMedia(unit) || isState(unit)) && !blocked(unit));
  if (!original.length) return;

  const moving = [...original.filter(isMedia), ...original.filter(isState)];

  if (anchor === -1 || units.indexOf(original.at(-1)) < anchor) {
    // Already ahead of every modifier/element: only put @media before states, keeping each slot's spacing.
    if (moving.every((unit, index) => unit === original[index])) return;
    const spacing = original.map((unit) => unit.nodes[0].raws.before);
    const slots = original.map((unit) => units.indexOf(unit));
    moving.forEach((unit, index) => {
      unit.nodes[0].raws.before = spacing[index];
      units[slots[index]] = unit;
    });
  }
  else {
    const rest = units.filter((unit) => !original.includes(unit));
    const at = rest.indexOf(units[anchor]);
    const indent = /([\t ]*)$/.exec(units[anchor].nodes[0].raws.before ?? "")[1];
    const neighbour = new Map(units.map((unit, index) => [unit, units[index - 1]]));
    rest.splice(at, 0, ...moving);
    // Units whose preceding statement is unchanged keep their spacing. Otherwise: two blank lines after
    // declarations (new group), one after pseudo rules or each other (same group).
    moving.forEach((unit) => {
      const before = rest[rest.indexOf(unit) - 1];
      if (before === neighbour.get(unit)) return;
      unit.nodes[0].raws.before = (!before ? newline
        : before.node?.type === "decl" ? newline.repeat(3) : newline.repeat(2)) + indent;
    });
    units.splice(0, units.length, ...rest);
  }
  container.removeAll();
  for (const unit of units) container.append(unit.nodes);
}

function nestPrefixes(container, indent, newline) {
  if (!container.nodes) return;
  for (const node of [...container.nodes]) nestPrefixes(node, indent, newline);
  if (container.type === "atrule" && /(?:^|-)keyframes$/i.test(container.name)) return;

  const units = unitsFor(container.nodes);
  const prefix = (unit) => unit.node?.type === "rule"
    ? /^(\.[a-zA-Z_][\w]*)-[\w-]+$/.exec(unit.node.selector.trim())?.[1]
    : undefined;

  for (let start = 0; start < units.length; ) {
    const name = prefix(units[start]);
    let end = start + 1;
    if (name) while (end < units.length && prefix(units[end]) === name) end++;
    if (!name || end - start < 2) {
      start = end;
      continue;
    }

    const first = units[start].nodes[0];
    const before = first.raws.before ?? "";
    const baseIndent = /(?:^|\n)([\t ]*)$/.exec(before)?.[1] ?? "";
    const wrapper = scss.parse(`${name} {}`).first;
    wrapper.raws.before = before;
    wrapper.raws.after = newline + baseIndent;
    container.insertBefore(first, wrapper);

    for (const unit of units.slice(start, end)) {
      unit.node.selector = "&" + unit.node.selector.trim().slice(name.length);
      for (const node of unit.nodes) {
        const shift = (value) => value?.replace(/(\r?\n)([\t ]*)(?=\S)/g, `$1$2${indent}`);
        const shiftBefore = (value) => value?.replace(/([\t ]*)$/, `$1${indent}`);
        node.raws.before = shiftBefore(node.raws.before);
        node.raws.after = /[\r\n]/.test(node.raws.after ?? "") ? shiftBefore(node.raws.after) : node.raws.after;
        node.walk?.((child) => {
          child.raws.before = shiftBefore(child.raws.before);
          child.raws.after = /[\r\n]/.test(child.raws.after ?? "") ? shiftBefore(child.raws.after) : child.raws.after;
          if (child.type === "rule") child.selector = shift(child.selector);
        });
        // Ensure standalone comments and inline input both start safely inside the wrapper.
        if (!/[\r\n]/.test(node.raws.before ?? "")) {
          node.raws.before = newline + baseIndent + indent;
        }
        wrapper.append(node);
      }
    }
    wrapper.first.raws.before = newline + baseIndent + indent;
    start = end;
  }
}

export function sortScss(source, file = "input.scss") {
  const root = scss.parse(source, { from: file });
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  hoistBlockAtRules(root, newline);
  sortContainer(root);
  const indent = source.match(/\n([\t ]+)\S/)?.[1] ?? "    ";
  nestPrefixes(root, indent, newline);
  sortContainer(root);
  return root.toString(scss.stringify);
}

async function collect(paths) {
  const files = new Set();
  async function visit(path, explicit = false) {
    const stat = await NodeFSP.lstat(path);
    if (stat.isSymbolicLink()) {
      if (explicit) throw new Error(`Refusing symlink: ${path}`);
      return;
    }
    if (stat.isDirectory()) {
      for (const entry of await NodeFSP.readdir(path, { withFileTypes: true })) {
        if (entry.name === ".git" || entry.name === "node_modules") continue;
        await visit(NodePath.join(path, entry.name));
      }
    } else if (stat.isFile() && NodePath.extname(path).toLowerCase() === ".scss") {
      files.add(path);
    } else if (explicit) {
      throw new Error(`Expected an SCSS file or directory: ${path}`);
    }
  }
  for (const path of paths) await visit(NodePath.resolve(path), true);
  if (!files.size) throw new Error("No SCSS files found.");
  return [...files].sort(compare);
}

async function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    process.stdout.write(help);
    return;
  }
  const modes = args.filter((arg) => arg === "--check" || arg === "--write");
  const paths = args.filter((arg) => !arg.startsWith("--"));
  if (
    modes.length !== 1 ||
    paths.length === 0 ||
    args.some((arg) => arg.startsWith("--") && !modes.includes(arg))
  ) {
    throw new Error(help);
  }
  // Parse the entire batch before writing so a syntax error cannot leave a partial batch.
  const changes = [];
  for (const file of await collect(paths)) {
    const source = await NodeFSP.readFile(file, "utf8");
    const output = sortScss(source, file);
    if (output !== source) changes.push({ file, output });
  }
  for (const { file, output } of changes) {
    if (modes[0] === "--write") await NodeFSP.writeFile(file, output, "utf8");
    console.log(`${modes[0] === "--write" ? "Sorted" : "Unsorted"}: ${file}`);
  }
  if (modes[0] === "--check" && changes.length) process.exitCode = 1;
}

// Older Node versions do not define import.meta.main and silently skipped the CLI.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`sort-scss: ${error.message}`);
    process.exitCode = 2;
  });
}
