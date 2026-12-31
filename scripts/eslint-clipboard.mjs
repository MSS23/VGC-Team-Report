// ESLint rule local/clipboard. It follows the clipboard and copyText through local names, because a name says nothing
// about what it refers to. A value that leaves the function (argument, property, return) cannot be followed, so that
// is an error too. `writeText` is left to no-restricted-properties, which rejects it on every object.
//
// The answer of copyText is followed as well: `path` holds the property names between a value and the answer inside
// it, and the code paths of ESLint say which reads can still see it. A function that returns the answer is treated as
// another copyText, so each of its callers must use the answer.
const COPY_MODULE = /(^|\/)copy-text(\.[jt]s)?$/;
const WRAPPERS = new Set(["ChainExpression", "TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "TSTypeAssertion"]);

const text = (node) => (node.type === "Literal" ? String(node.value) : node.type === "TemplateLiteral" && !node.expressions.length ? node.quasis[0].value.cooked : undefined);
const unwrap = (node) => (WRAPPERS.has(node.type) ? unwrap(node.expression) : node);
/** An undefined name can be any name. */
const canBe = (a, b) => a === undefined || b === undefined || a === b;
const isCopyModule = (source) => COPY_MODULE.test((source && text(source)) ?? "");

/** The parent has the value of `node`, or can have it. */
const passesOn = (parent, node) =>
  WRAPPERS.has(parent.type) ||
  (parent.type === "LogicalExpression" && (parent.right === node || parent.operator !== "&&")) ||
  (parent.type === "ConditionalExpression" && parent.test !== node) ||
  (parent.type === "SequenceExpression" && parent.expressions.at(-1) === node);

/** The code only asks whether the value is there. */
const isTest = (parent) => ["IfStatement", "ConditionalExpression", "LogicalExpression", "UnaryExpression", "BinaryExpression", "ExpressionStatement"].includes(parent.type);

/** In a path: what a call of the function returns. */
const CALL = "()";

const functionAround = (node) => {
  let owner = node.parent;
  while (owner && !/Function/.test(owner.type)) owner = owner.parent;
  return owner;
};

export const clipboard = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      write: "Copy with useCopy, or copyText from src/lib/utils/copy-text.ts. They handle a refused clipboard.",
      answer: "Await copyText and use its answer, or use useCopy, to tell the reader when nothing was copied.",
      helper: "Call copyText where its answer is used. ESLint cannot check the answer of a function that is passed on.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const reported = new Set();
    const report = (node, messageId) => {
      if (messageId && !reported.has(node)) context.report({ node, messageId });
      reported.add(node);
    };
    const variableOf = (id) => {
      for (let scope = sourceCode.getScope(id); scope; scope = scope.upper) if (scope.set.has(id.name)) return scope.set.get(id.name);
    };
    /** The text of a literal, or of a variable that only ever holds one. */
    const constant = (node, seen = new Set()) => {
      node = unwrap(node);
      if (node.type !== "Identifier") return text(node);
      const variable = variableOf(node);
      const [def, ...others] = variable?.defs ?? [];
      if (def?.type !== "Variable" || others.length || def.node.id.type !== "Identifier" || !def.node.init || seen.has(variable)) return;
      if (variable.references.some((r) => r.isWrite() && !r.init)) return;
      return constant(def.node.init, seen.add(variable));
    };
    /** The name of a member or a property. Undefined when only the running code knows it. */
    const nameOf = ({ computed, property, key }) => (computed ? constant(property ?? key) : ((property ?? key).name ?? text(property ?? key)));
    const isExported = (id) => id.parent.type === "VariableDeclarator" && id.parent.parent.parent.type === "ExportNamedDeclaration";

    // A kind says what happens to a followed value: `use` at the place where it is used, `pick` for a destructured
    // property (name undefined: unknown or rest).
    const followed = new Set();
    const follow = (node, kind) => {
      if (followed.has(node)) return;
      followed.add(node);
      const { parent } = node;
      if (parent.type === "VariableDeclarator") bind(parent.id, kind);
      else if (parent.type === "AssignmentExpression" && parent.right === node) {
        bind(parent.left, kind);
        follow(parent, kind);
      } else if (passesOn(parent, node)) follow(parent, kind);
      else kind.use(node, parent);
    };
    const followVariable = (variable, kind) => {
      for (const reference of variable.references) {
        if (reference.isRead() && reference.identifier.parent.type !== "TSTypeQuery") follow(reference.identifier, kind);
      }
    };
    const bind = (target, kind) => {
      if (target.type === "AssignmentPattern") bind(target.left, kind);
      else if (target.type === "ObjectPattern") for (const property of target.properties) kind.pick(property, property.type === "Property" ? nameOf(property) : undefined);
      else {
        const variable = target.type === "Identifier" && !isExported(target) && variableOf(target);
        if (variable) followVariable(variable, kind);
        else report(target, kind.escape);
      }
    };

    const clipboardKind = {
      escape: "write",
      use(node, parent) {
        if (parent.type === "MemberExpression" && parent.object === node) this.pick(parent, nameOf(parent));
        else if (isTest(parent) || (parent.type === "AssignmentExpression" && parent.left === node)) return;
        // The receiver in readText.call(navigator.clipboard). A write is reported where the code takes `write`.
        else if (parent.type === "CallExpression" && parent.arguments[0] === node && parent.callee.type === "MemberExpression" && ["call", "apply", "bind"].includes(nameOf(parent.callee))) return;
        else report(node, "write");
      },
      pick(node, name) {
        // no-restricted-properties sees `writeText`, but not a variable that holds it.
        const isHidden = name === "writeText" && node.computed && text(node.property ?? node.key) === undefined;
        if (name === undefined || name === "write" || isHidden) report(node, "write");
      },
    };
    // MemberExpression finds the clipboard by its name. This one only rejects a name that nobody can read.
    const navigatorKind = {
      use(node, parent) {
        if (parent.type === "MemberExpression" && parent.object === node) this.pick(parent, nameOf(parent));
      },
      pick(node, name) {
        if (name === undefined) report(node, "write");
      },
    };
    /** copyText, or a function that returns its answer at `path`. */
    const helperOf = (isAsync, path) => ({
      escape: "helper",
      use(node, parent) {
        if (parent.type === "CallExpression" && parent.callee === node) {
          let answer = parent;
          while (WRAPPERS.has(answer.parent.type)) answer = answer.parent;
          if (isAsync) answer = answer.parent;
          if (isAsync && answer.type !== "AwaitExpression") return report(parent, "answer");
          const returned = new Map();
          if (isUsed(answer, path, { seen: new Set(), returned, copier: functionAround(answer) })) return;
          if (!returned.size) report(parent, "answer");
          for (const [owner, at] of returned) followFunction(owner, helperOf(owner.async, at));
        } else if (!isTest(parent)) report(node, "helper");
      },
      pick: (node) => report(node, "helper"),
    });
    const helperKind = helperOf(true, []);
    const followFunction = (owner, kind) => {
      if (/^Export/.test(owner.parent.type)) return report(owner.id ?? owner, kind.escape);
      for (const variable of sourceCode.getDeclaredVariables(owner)) if (variable.defs[0].type === "FunctionName") followVariable(variable, kind);
      if (owner.type !== "FunctionDeclaration") follow(owner, kind);
    };
    const moduleKind = {
      escape: "helper",
      use(node, parent) {
        if (parent.type !== "MemberExpression" || parent.object !== node) report(node, "helper");
        else if (nameOf(parent) === "copyText") follow(parent, helperKind);
        else this.pick(parent, nameOf(parent));
      },
      pick(node, name) {
        if (name === undefined) report(node, "helper");
        else if (name === "copyText") bind(node.value, helperKind);
      },
    };

    // What runs in each segment of a code path, in order: reads, finished assignments and the creation of functions.
    const events = new Map();
    const places = new Map();
    const paths = [];
    const entries = new Map();
    const exits = new Map();
    const happens = (node) => {
      for (const segment of paths.at(-1)?.segments ?? []) {
        places.set(node, [...(places.get(node) ?? []), [segment, events.get(segment).push(node)]]);
      }
    };
    // Where a function can run: each mention of its name, or the place where it is created.
    const runs = new Map();
    const functionAt = new Map();
    const findRuns = () => {
      for (const owner of entries.keys()) {
        if (owner.type === "Program") continue;
        const id = owner.type === "FunctionDeclaration" ? owner.id : owner.parent.type === "VariableDeclarator" && owner.parent.id.type === "Identifier" && owner.parent.id;
        const mentions = id ? (variableOf(id)?.references ?? []).filter((r) => r.isRead()).map((r) => r.identifier) : [owner];
        runs.set(owner, mentions);
        for (const mention of mentions) functionAt.set(mention, owner);
      }
    };

    /** The assignment to `target` replaces the value at `path` in `variable`. */
    const replaces = (target, variable, path) => {
      switch (target?.type) {
        case "Identifier":
          return variableOf(target) === variable;
        case "AssignmentPattern":
          return replaces(target.left, variable, path);
        case "ObjectPattern":
          return target.properties.some((property) => replaces(property.value ?? property.argument, variable, path));
        case "ArrayPattern":
          return target.elements.some((element) => replaces(element?.argument ?? element, variable, path));
        case "MemberExpression": {
          const { root, names } = memberPath(target);
          return root.type === "Identifier" && variableOf(root) === variable && names.length <= path.length && names.every((name, i) => name !== undefined && name === path[i]);
        }
        default:
          return false;
      }
    };
    const memberPath = (node, names = []) => {
      node = unwrap(node);
      return node.type === "MemberExpression" ? memberPath(node.object, [nameOf(node), ...names]) : { root: node, names };
    };

    /** `console.log`, every call of `posthog` and the like: they tell a developer, never the user. */
    const isTelemetry = (callee) => {
      const { root, names } = memberPath(callee);
      if (root.type !== "Identifier") return false;
      if (root.name === "posthog") return true; // from usePostHog, so it is a local variable
      if (variableOf(root)?.defs.length) return false;
      return root.name === "console" || (["window", "globalThis", "self"].includes(root.name) && names[0] === "console");
    };

    /** `String(ok)` and the like only change the form of the answer. */
    const isFormat = (callee) => {
      const { root } = memberPath(callee);
      return ["String", "Boolean", "Number", "JSON"].includes(root.name) && !variableOf(root)?.defs.length;
    };
    /** Code that does nothing itself, or only writes to the console or to analytics. A choice between two of these is not a check. */
    const isIdle = (node) => {
      if (!node) return true;
      node = unwrap(node);
      if (node.type === "BlockStatement") return node.body.every(isIdle);
      if (node.type === "ExpressionStatement") return isIdle(node.expression);
      if (node.type === "VariableDeclaration") return node.declarations.every(({ init }) => isIdle(init));
      return ["Literal", "TemplateLiteral", "Identifier", "MemberExpression", "NewExpression", "ObjectExpression", "EmptyStatement"].includes(node.type) || (node.type === "CallExpression" && isTelemetry(node.callee));
    };

    /** The value of a choice goes somewhere, so that place says if the answer is used, not the choice. */
    const isKept = ({ parent }) =>
      WRAPPERS.has(parent.type) || ["ConditionalExpression", "LogicalExpression"].includes(parent.type)
        ? isKept(parent)
        : ["VariableDeclarator", "AssignmentExpression", "TemplateLiteral", "BinaryExpression", "Property", "ArrayExpression", "CallExpression"].includes(parent.type);

    /** The reads of `variable` that can still see the value that `assignment` put at `path`. */
    const readsAfter = (assignment, variable, path) => {
      const reads = new Set(variable.references.filter((r) => r.isRead()).map((r) => r.identifier));
      const found = new Set();
      const visited = new Set();
      const enter = (owner) => walk(entries.get(owner), 0);
      const isLocalTo = (owner) => {
        for (let scope = variable.scope; scope; scope = scope.upper) if (scope.block === owner) return true;
        return owner.type === "Program";
      };
      // The value outlives the function `owner`, so the code after a call can see it, and so can code that runs later.
      const leave = (owner) => {
        const mentions = isLocalTo(owner) ? [] : runs.get(owner);
        for (const mention of mentions) for (const [segment, next] of places.get(mention) ?? []) walk(segment, next);
        if (mentions.length && mentions.every((mention) => mention.parent.type === "CallExpression" && mention.parent.callee === mention)) return;
        for (const read of reads) {
          const reader = functionAround(read);
          if (reader && !isLocalTo(reader)) enter(reader);
        }
      };
      const walk = (segment, start) => {
        const key = events.get(segment)?.[start] ?? segment;
        if (visited.has(key)) return;
        visited.add(key);
        for (const node of (events.get(segment) ?? []).slice(start)) {
          if (reads.has(node)) found.add(node);
          if (functionAt.has(node)) enter(functionAt.get(node));
          const target = node.type === "VariableDeclarator" ? node.init && node.id : node.operator === "=" && node.left;
          if (target && replaces(target, variable, path)) return;
        }
        for (const next of segment.nextSegments) walk(next, 0);
        if (exits.has(segment)) leave(exits.get(segment));
      };
      for (const [segment, next] of places.get(assignment) ?? []) walk(segment, next);
      return found;
    };

    /** `assignment` puts the answer into `target`, at `path`. */
    const isStoredForUse = (target, path, assignment, state) => {
      const [name, ...rest] = path;
      switch (target?.type) {
        case "AssignmentPattern":
          return isStoredForUse(target.left, path, assignment, state);
        case "ObjectPattern":
          return path.length > 0 && target.properties.some((property) =>
            property.type === "RestElement"
              ? !target.properties.some((picked) => picked !== property && name !== undefined && nameOf(picked) === name) && isStoredForUse(property.argument, path, assignment, state)
              : canBe(nameOf(property), name) && isStoredForUse(property.value, rest, assignment, state));
        case "ArrayPattern":
          return path.length > 0 && target.elements.some((element, i) =>
            element?.type === "RestElement"
              ? isStoredForUse(element.argument, [undefined, ...rest], assignment, state)
              : canBe(String(i), name) && isStoredForUse(element, rest, assignment, state));
        case "Identifier":
        case "MemberExpression": {
          if (state.seen.has(target)) return false;
          state.seen.add(target);
          const { root, names } = memberPath(target);
          const variable = root.type === "Identifier" && variableOf(root);
          if (!variable || isExported(root)) return true;
          const full = [...names, ...path];
          const reads = readsAfter(assignment, variable, full);
          if (names.length) {
            // Other code can hold the same object, unless it is a literal that never left this variable.
            const [def] = variable.defs;
            if (def?.type !== "Variable" || !["ObjectExpression", "ArrayExpression"].includes(def.node.init && unwrap(def.node.init).type)) return true;
            for (const { identifier } of variable.references) if (identifier !== def.name && identifier.parent.type !== "MemberExpression") reads.add(identifier);
          }
          return [...reads].some((read) => isUsed(read, full, state));
        }
        default:
          return Boolean(target);
      }
    };

    /** Code looks at the answer, which is at `path` in the value of `node`. A function that returns it goes to `state.returned`. */
    const isUsed = (node, path, state) => {
      const { parent } = node;
      const isAnswer = !path.length; // An object that holds the answer is always true, so a test of it says nothing.
      switch (parent.type) {
        case "ExpressionStatement":
        case "TSTypeQuery":
          return false;
        case "IfStatement":
          return isAnswer && !(isIdle(parent.consequent) && isIdle(parent.alternate));
        case "WhileStatement":
        case "DoWhileStatement":
          return isAnswer;
        case "ForStatement":
          return parent.test === node && isAnswer;
        case "UnaryExpression":
          return isAnswer && !["void", "typeof"].includes(parent.operator) && isUsed(parent, path, state);
        case "BinaryExpression":
          return isAnswer && isUsed(parent, path, state);
        case "TemplateLiteral":
          return isUsed(parent, [], state);
        case "AwaitExpression":
        case "ObjectExpression":
          return isUsed(parent, path, state);
        case "SpreadElement":
          if (parent.parent.type === "ArrayExpression") return isUsed(parent.parent, [undefined, ...path.slice(1)], state);
          if (parent.parent.type === "CallExpression") return !isTelemetry(parent.parent.callee);
          return parent.parent.type !== "ObjectExpression" || isUsed(parent.parent, path, state);
        case "Property":
          return isUsed(parent, [nameOf(parent), ...path], state);
        case "ArrayExpression": {
          const i = parent.elements.indexOf(node);
          const isShifted = parent.elements.slice(0, i).some((element) => element?.type === "SpreadElement");
          return isUsed(parent, [isShifted ? undefined : String(i), ...path], state);
        }
        case "MemberExpression":
          if (parent.object !== node) return isAnswer;
          if (isAnswer || canBe(nameOf(parent), path[0])) return isUsed(parent, path.slice(1), state);
          // A method, such as every() of an array of answers, sees all that the object holds.
          return parent.parent.type === "CallExpression" && parent.parent.callee === parent && isUsed(parent.parent, [], state);
        case "CallExpression":
          if (parent.callee !== node) return isFormat(parent.callee) ? isUsed(parent, [], state) : !isTelemetry(parent.callee);
          return (isAnswer || path[0] === CALL) && isUsed(parent, path.slice(1), state);
        case "SequenceExpression":
          return parent.expressions.at(-1) === node && isUsed(parent, path, state);
        case "LogicalExpression": // The answer is a boolean, so ?? never looks at it.
          if (parent.left === node && isAnswer && parent.operator !== "??") return (!isKept(parent) && !isIdle(parent.right)) || isUsed(parent, path, state);
          return (parent.right === node || isAnswer || parent.operator !== "&&") && isUsed(parent, path, state);
        case "ConditionalExpression":
          if (parent.test !== node) return isUsed(parent, path, state);
          return isAnswer && ((!isKept(parent) && !(isIdle(parent.consequent) && isIdle(parent.alternate))) || isUsed(parent, path, state));
        case "VariableDeclarator":
          return isStoredForUse(parent.id, path, parent, state);
        case "AssignmentExpression":
          return parent.right === node && (isStoredForUse(parent.left, path, parent, state) || isUsed(parent, path, state));
        case "ArrowFunctionExpression":
        case "ReturnStatement": {
          const owner = parent.type === "ReturnStatement" ? functionAround(parent) : parent;
          for (let around = state.copier; around; around = functionAround(around)) {
            if (around !== owner) continue;
            state.returned.set(owner, path);
            return false;
          }
          // It copies nothing, it only hands on an answer from outside, as in setResult((old) => ({ ...old, ok })).
          if (owner.type !== "FunctionDeclaration") return isUsed(owner, [CALL, ...path], state);
          if (state.seen.has(owner)) return false;
          state.seen.add(owner);
          return variableOf(owner.id).references.some((r) => r.isRead() && isUsed(r.identifier, [CALL, ...path], state));
        }
        default:
          return !WRAPPERS.has(parent.type) || isUsed(parent, path, state);
      }
    };

    const later = [];
    const segmentStarts = (segment) => {
      events.set(segment, []);
      paths.at(-1).segments.add(segment);
    };
    const segmentEnds = (segment) => paths.at(-1).segments.delete(segment);
    return {
      onCodePathStart(path, node) {
        happens(node);
        entries.set(node, path.initialSegment);
        paths.push({ segments: new Set() });
      },
      onCodePathEnd(path, node) {
        for (const segment of path.finalSegments) exits.set(segment, node);
        paths.pop();
      },
      onCodePathSegmentStart: segmentStarts,
      onCodePathSegmentEnd: segmentEnds,
      Identifier: happens,
      ":matches(AssignmentExpression, VariableDeclarator):exit": happens,
      "Program:exit"(node) {
        if (later.length) findRuns();
        const { set, through } = sourceCode.getScope(node);
        for (const { identifier } of [...(set.get("navigator")?.references ?? []), ...through]) if (identifier.name === "navigator") follow(identifier, navigatorKind);
        for (const check of later) check();
      },
      MemberExpression(node) {
        const name = nameOf(node);
        if (name === "navigator") follow(node, navigatorKind);
        if (name === "clipboard" || (name === "prototype" && node.object.name === "Clipboard")) follow(node, clipboardKind);
        // A parameter with that name.
        if (node.object.name === "clipboard" && name === "write") report(node, "write");
      },
      "ObjectPattern > Property"(node) {
        if (nameOf(node) === "clipboard") bind(node.value, clipboardKind);
      },
      ImportDeclaration(node) {
        if (!isCopyModule(node.source)) return;
        for (const specifier of node.specifiers) {
          const [variable] = sourceCode.getDeclaredVariables(specifier);
          if (specifier.type === "ImportNamespaceSpecifier") later.push(() => followVariable(variable, moduleKind));
          else if ((specifier.imported?.name ?? specifier.imported?.value) === "copyText") later.push(() => followVariable(variable, helperKind));
        }
      },
      ImportExpression(node) {
        if (!isCopyModule(node.source)) return;
        if (node.parent.type === "AwaitExpression") later.push(() => follow(node.parent, moduleKind));
        else report(node, "helper");
      },
      ":matches(ExportNamedDeclaration, ExportAllDeclaration)"(node) {
        if (isCopyModule(node.source)) report(node, "helper");
      },
    };
  },
};
