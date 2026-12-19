// Writes the API and project types, and the label lists, of this repo as Swift and Kotlin for the two phone apps.
//
//   npx tsx scripts/build-app-models.mjs
//
// The two app repos sit next to this one; IOS_DIR and ANDROID_DIR point somewhere else, such as a worktree.
//
// Types come from the TypeScript checker, so `extends`, `Pick` and `&` arrive flattened. Everything decodes
// forgivingly: a missing or odd value becomes the default, an unknown enum value stays as text.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// the apps sit next to this repo; IOS_DIR and ANDROID_DIR point at another copy, such as a worktree
const IOS = path.join(process.env.IOS_DIR || path.join(root, "../edity_ios"), "Edity/Core/Generated");
const ANDROID = path.join(process.env.ANDROID_DIR || path.join(root, "../edity_android"), "app/src/main/java/com/edity/app/core/generated");
const NOTE = "Generated from the web repo by scripts/build-app-models.mjs. Do not edit by hand.";

/* ------------------------------------------------------------------ types */

const SOURCES = ["src/lib/api/types.ts", "src/lib/ai/contracts.ts", "src/lib/ai/reference.ts", "src/lib/ai/template-spec.ts", "src/lib/editor/types.ts"];
const SKIP = /^(Admin|Paged$|VisualClip$|ClipKeys$|ClipBase$|MediaClipFields$|(Video|Image|Audio|Text|Sticker|Effect)Clip$)/;
// names that would shadow the platform's own
const RENAME = { Transform: "LayerTransform", Transition: "ClipTransition", Template: "ClipTemplate", Track: "TimelineTrack", Platform: "SocialPlatform", Service: "CreatorService", Review: "OrderReview" };

const config = ts.getParsedCommandLineOfConfigFile(path.join(root, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(String(d.messageText)); } });
const program = ts.createProgram(SOURCES.map((f) => path.join(root, f)), { ...config.options, noEmit: true });
const checker = program.getTypeChecker();

const structs = new Map(); // name -> [{ key, type, optional, doc }]
const enums = new Map(); // name -> string[]
const named = new Map(); // ts symbol -> name
const todo = [];

const F = ts.TypeFlags;
const isNullish = (t) => !!(t.flags & (F.Undefined | F.Null));
const isStr = (t) => !!(t.flags & F.StringLike);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const prim = (k) => ({ k });

for (const f of SOURCES) {
  const sf = program.getSourceFile(path.join(root, f));
  ts.forEachChild(sf, (n) => {
    if (!(ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) || n.typeParameters || SKIP.test(n.name.text)) return;
    const type = checker.getTypeAtLocation(n.name);
    // a plain dictionary has no fields of its own: written out where it is used
    if (checker.getIndexInfoOfType(type, ts.IndexKind.String) && !checker.getPropertiesOfType(type).length) return;
    const name = RENAME[n.name.text] ?? n.name.text;
    if (type.aliasSymbol) named.set(type.aliasSymbol, name);
    else if (type.symbol) named.set(type.symbol, name);
    todo.push([name, type]);
  });
}

/** the app's own description of a type: string, number, bool, json, {list}, {map}, {ref} */
function shape(type, hint) {
  const own = named.get(type.aliasSymbol);
  if (type.isUnion()) {
    const parts = type.types.filter((t) => !isNullish(t));
    if (parts.length === 1) return shape(parts[0], hint);
    if (parts.every(isStr)) {
      const name = own ?? aliasOf(parts);
      return name && enums.has(name) ? { k: "enum", ref: name } : prim("string");
    }
    if (parts.every((t) => t.flags & F.BooleanLike)) return prim("bool");
    if (parts.every((t) => t.flags & F.NumberLike)) return prim("number");
    if (parts.every((t) => t.flags & F.Object && !checker.isArrayType(t))) return own ? { k: "struct", ref: own } : struct(type, hint);
    return prim("json");
  }
  if (type.flags & F.BooleanLike) return prim("bool");
  if (type.flags & F.NumberLike) return prim("number");
  if (isStr(type)) return prim("string");
  if (type.flags & (F.Any | F.Unknown)) return prim("json");
  if (checker.isArrayType(type) || checker.isTupleType(type)) return { k: "list", of: shape(checker.getTypeArguments(type)[0], hint.replace(/ies$/, "y").replace(/s$/, "")) };
  const name = own ?? named.get(type.symbol);
  if (name && structs.has(name)) return { k: "struct", ref: name };
  const index = checker.getIndexInfoOfType(type, ts.IndexKind.String);
  if (index) return { k: "map", of: shape(index.type, hint) };
  // Record<union, T> and Partial<Record<…>>: same value under a known set of keys
  if (type.aliasSymbol && ["Record", "Partial"].includes(type.aliasSymbol.name) && !own) {
    const props = checker.getPropertiesOfType(type);
    if (props.length) return { k: "map", of: shape(checker.getTypeOfSymbol(props[0]), hint) };
  }
  if (type.flags & F.Object || type.isIntersection()) return struct(type, hint);
  return prim("json");
}

/** unions lose their alias when made optional: find the named enum with the same members */
function aliasOf(parts) {
  const key = parts.map((t) => t.value).sort().join("|");
  for (const [name, values] of enums) if ([...values].sort().join("|") === key) return name;
}

function struct(type, name) {
  if (!structs.has(name)) {
    structs.set(name, []);
    fill(name, type);
  }
  return { k: "struct", ref: name };
}

function fill(name, type) {
  const parts = type.isUnion() ? type.types.filter((t) => !isNullish(t)) : [type];
  const props = new Map();
  for (const part of parts)
    for (const p of checker.getPropertiesOfType(part)) {
      const t = checker.getTypeOfSymbol(p);
      if (checker.getSignaturesOfType(t, ts.SignatureKind.Call).length) continue;
      const optional = !!(p.flags & ts.SymbolFlags.Optional) || (t.isUnion() && t.types.some(isNullish));
      const was = props.get(p.name);
      if (was) { was.seen++; was.optional ||= optional; if (!was.types.includes(t)) was.types.push(t); continue; }
      const doc = ts.displayPartsToString(p.getDocumentationComment(checker)).replace(/\s+/g, " ").trim();
      props.set(p.name, { key: p.name, optional, types: [t], doc, seen: 1 });
    }
  structs.set(name, [...props.values()].map((p) => {
    const shapes = p.types.map((t) => shape(t, name + cap(p.key)));
    const same = shapes.every((s) => JSON.stringify(s) === JSON.stringify(shapes[0]));
    return { key: p.key, doc: p.doc, optional: p.optional || p.seen < parts.length, type: same ? shapes[0] : shapes.every((s) => s.k === "enum" || s.k === "string") ? prim("string") : prim("json") };
  }));
}

for (const [name, type] of todo) {
  const parts = type.isUnion() ? type.types.filter((t) => !isNullish(t)) : [type];
  if (parts.every(isStr)) { if (parts.every((t) => t.isStringLiteral())) enums.set(name, parts.map((t) => t.value)); }
  else if (parts.every((t) => t.flags & F.Object || t.isIntersection()) && !parts.some((t) => checker.isArrayType(t) || checker.isTupleType(t))) structs.set(name, null);
}
for (const [name, type] of todo) if (structs.get(name) === null) fill(name, type);

/* ------------------------------------------------------------------ labels */

const LABELS = ["src/lib/api/types.ts", "src/lib/ai/contracts.ts", "src/lib/ai/template-spec.ts", "src/lib/market/labels.ts", "src/lib/editor/presets.ts", "src/lib/editor/font-meta.ts"];
const CATALOG = ["src/lib/editor/presets.ts", "src/lib/editor/font-meta.ts", "src/lib/editor/types.ts", "src/lib/ai/contracts.ts", "src/lib/ai/catalog.ts"];
const camel = (s) => s.toLowerCase().replace(/_(\w)/g, (_, c) => c.toUpperCase());
const labels = new Map();
for (const f of LABELS) {
  const m = await import(pathToFileURL(path.join(root, f)).href);
  for (const [key, v] of Object.entries(m)) {
    if (!v || typeof v !== "object" || Array.isArray(v) || /SCHEMA|DEFAULT|BASE_/.test(key)) continue;
    const rows = Object.entries(v);
    if (!rows.length) continue;
    if (rows.every(([, x]) => typeof x === "string")) labels.set(camel(key), rows);
    else if (rows.every(([, x]) => x && typeof x === "object" && !Array.isArray(x)))
      for (const field of new Set(rows.flatMap(([, x]) => Object.keys(x)))) {
        const part = rows.filter(([, x]) => typeof x[field] === "string").map(([id, x]) => [id, x[field]]);
        if (part.length === rows.length) labels.set(camel(key) + (field === "label" ? "" : cap(field)), part);
      }
  }
}

/** everything the editor needs by value; objects become lists of { id, … } so their order survives */
const catalog = {};
for (const f of CATALOG) {
  const m = await import(pathToFileURL(path.join(root, f)).href);
  for (const [key, v] of Object.entries(m)) {
    if (typeof v === "function" || v == null || /SCHEMA/.test(key)) continue;
    if (typeof v !== "object") { catalog[key] = v; continue; }
    if (Array.isArray(v)) { catalog[key] = v; continue; }
    const rows = Object.entries(v);
    catalog[key] = rows.length && rows.every(([, x]) => x && typeof x === "object" && !Array.isArray(x)) ? rows.map(([id, x]) => ({ id, ...x })) : v;
  }
}

/* ------------------------------------------------------------------ Swift */

const SWIFT_WORDS = new Set("as break case catch class continue default defer do else enum extension fallthrough false for func guard if import in init inout internal is let nil operator private protocol public repeat return self static struct subscript super switch throw throws true try typealias var where while".split(" "));
const KOTLIN_WORDS = new Set("as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while".split(" "));
const swiftId = (s) => { let c = s.replace(/[^A-Za-z0-9]+(.)?/g, (_, x) => (x ? x.toUpperCase() : "")); if (/^\d/.test(c)) c = "n" + c; return SWIFT_WORDS.has(c) ? "`" + c + "`" : c; };
const kotlinId = (s) => (KOTLIN_WORDS.has(s) ? "`" + s + "`" : s);
const q = (s) => JSON.stringify(s);

const swiftType = (t) => ({ string: () => "String", number: () => "Double", bool: () => "Bool", json: () => "JSONValue", enum: () => t.ref, struct: () => t.ref, list: () => `[${swiftType(t.of)}]`, map: () => `[String: ${swiftType(t.of)}]` })[t.k]();
const swiftDefault = (t) => ({ string: '""', number: "0", bool: "false", json: ".null", enum: '""', struct: `${t.ref}()`, list: "[]", map: "[:]" })[t.k];

let swift = `// ${NOTE}\n\nimport Foundation\n\n`;
for (const [name, values] of [...enums].sort(([a], [b]) => a.localeCompare(b))) {
  swift += `struct ${name}: LooseText {\n    let rawValue: String\n    init(rawValue: String) { self.rawValue = rawValue }\n`;
  for (const v of values) swift += `    static let ${swiftId(v)} = ${name}(rawValue: ${q(v)})\n`;
  swift += `    static let all: [${name}] = [${values.map((v) => "." + swiftId(v)).join(", ")}]\n}\n\n`;
}
for (const [name, props] of [...structs].sort(([a], [b]) => a.localeCompare(b))) {
  const id = props.some((p) => p.key === "id" && !p.optional && ["string", "enum"].includes(p.type.k));
  swift += `struct ${name}: Codable, Hashable, Sendable${id ? ", Identifiable" : ""} {\n`;
  for (const p of props) {
    if (p.doc) swift += `    /// ${p.doc}\n`;
    swift += `    var ${swiftId(p.key)}: ${swiftType(p.type)}${p.optional ? "?" : ""}${p.optional ? "" : ` = ${swiftDefault(p.type)}`}\n`;
  }
  if (props.length) {
    swift += `\n    enum CodingKeys: String, CodingKey { case ${props.map((p) => (swiftId(p.key).replaceAll("`", "") === p.key ? swiftId(p.key) : `${swiftId(p.key)} = ${q(p.key)}`)).join(", ")} }\n}\n\n`;
    swift += `extension ${name} {\n    init(from decoder: Decoder) throws {\n        let c = try decoder.container(keyedBy: CodingKeys.self)\n`;
    for (const p of props) swift += `        ${swiftId(p.key)} = ${p.optional ? `c.loose(.${swiftId(p.key)})` : `c.loose(.${swiftId(p.key)}) ?? ${swiftDefault(p.type)}`}\n`;
    swift += `    }\n}\n\n`;
  } else swift += `}\n\n`;
}
let swiftLabels = `// ${NOTE}\n\nimport Foundation\n\n/// Thai words for the values the server sends, in the order the website shows them.\nenum Labels {\n`;
for (const [name, rows] of labels) swiftLabels += `    static let ${swiftId(name)} = LabelMap([\n${rows.map(([k, v]) => `        (${q(k)}, ${q(v)}),`).join("\n")}\n    ])\n`;
swiftLabels += `}\n`;

/* ------------------------------------------------------------------ Kotlin */

const kotlinType = (t) => ({ string: () => "String", number: () => "Double", bool: () => "Boolean", json: () => "JsonElement", enum: () => t.ref, struct: () => t.ref, list: () => `List<${kotlinType(t.of)}>`, map: () => `Map<String, ${kotlinType(t.of)}>` })[t.k]();
const kotlinDefault = (t) => ({ string: '""', number: "0.0", bool: "false", json: "JsonNull", enum: '""', struct: `${t.ref}()`, list: "emptyList()", map: "emptyMap()" })[t.k];
const kq = (s) => JSON.stringify(s).replaceAll("$", "\\$");
let kotlin = `// ${NOTE}\n@file:Suppress("unused", "SpellCheckingInspection")\n\npackage com.edity.app.core.generated\n\nimport kotlinx.serialization.Serializable\nimport kotlinx.serialization.json.JsonElement\nimport kotlinx.serialization.json.JsonNull\n\n`;
for (const [name, values] of [...enums].sort(([a], [b]) => a.localeCompare(b))) {
  kotlin += `/** one of [${name}s], or a newer value this version does not know */\ntypealias ${name} = String\n\nobject ${name}s {\n`;
  for (const v of values) kotlin += `    const val ${v.replace(/[^A-Za-z0-9]+/g, "_").replace(/^(\d)/, "N$1").toUpperCase()} = ${kq(v)}\n`;
  kotlin += `    val all = listOf(${values.map(kq).join(", ")})\n}\n\n`;
}
for (const [name, props] of [...structs].sort(([a], [b]) => a.localeCompare(b))) {
  if (!props.length) { kotlin += `@Serializable\nclass ${name}\n\n`; continue; }
  kotlin += `@Serializable\ndata class ${name}(\n`;
  for (const p of props) {
    if (p.doc) kotlin += `    /** ${p.doc.replaceAll("*/", "* /").replaceAll("/*", "/ *")} */\n`;
    kotlin += `    val ${kotlinId(p.key)}: ${kotlinType(p.type)}${p.optional ? "? = null" : ` = ${kotlinDefault(p.type)}`},\n`;
  }
  kotlin += `)\n\n`;
}
let kotlinLabels = `// ${NOTE}\n\npackage com.edity.app.core.generated\n\n/** Thai words for the values the server sends, in the order the website shows them. */\nobject Labels {\n`;
for (const [name, rows] of labels) kotlinLabels += `    val ${name}: Map<String, String> = linkedMapOf(\n${rows.map(([k, v]) => `        ${kq(k)} to ${kq(v)},`).join("\n")}\n    )\n`;
kotlinLabels += `}\n`;

/* ------------------------------------------------------------------ out */

const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); console.log(path.relative(path.join(root, ".."), file), Math.round(text.length / 1024) + " KB"); };
put(path.join(IOS, "ApiModels.swift"), swift);
put(path.join(IOS, "Labels.swift"), swiftLabels);
put(path.join(IOS, "../../Resources/editor-catalog.json"), JSON.stringify(catalog, null, 1));
put(path.join(ANDROID, "ApiModels.kt"), kotlin);
put(path.join(ANDROID, "Labels.kt"), kotlinLabels);
put(path.join(ANDROID, "../../../../../../assets/editor-catalog.json"), JSON.stringify(catalog, null, 1));
console.log(structs.size, "types,", enums.size, "value lists,", labels.size, "label lists");
console.log("labels:", [...labels.keys()].join(" "));
console.log("catalog:", Object.keys(catalog).join(" "));
