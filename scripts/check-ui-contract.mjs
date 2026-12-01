#!/usr/bin/env node
// 硬约束：组件与页面只能从 src/components/ui 取控件；
// 禁止在控件库外直接 import Ring UI 或使用原生交互元素；所有交互控件必须接线。
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const srcRoot = path.join(root, "src");
const uiRoot = path.join(srcRoot, "components", "ui");
const errors = [];

const rel = (file) => path.relative(root, file).split(path.sep).join("/");
const isInside = (file, dir) => {
  const relative = path.relative(dir, file);
  return (
    relative !== "" &&
    !relative.startsWith("..") &&
    !path.isAbsolute(relative)
  );
};
const parse = (file) =>
  ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
const lineOf = (sf, node) =>
  sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

const sourceFiles = fs
  .readdirSync(srcRoot, { recursive: true })
  .filter((entry) => typeof entry === "string" && /\.(ts|tsx)$/.test(entry))
  .map((entry) => path.join(srcRoot, entry));

const isRingUI = (spec) =>
  spec === "@jetbrains/ring-ui-built" ||
  spec.startsWith("@jetbrains/ring-ui-built/") ||
  spec === "@jetbrains/ring-ui" ||
  spec.startsWith("@jetbrains/ring-ui/");

// 1) Ring UI 只允许出现在控件库内部。
for (const file of sourceFiles) {
  if (isInside(file, uiRoot)) continue;
  const sf = parse(file);
  const visit = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      if (isRingUI(node.moduleSpecifier.text)) {
        errors.push(
          `${rel(file)}:${lineOf(sf, node)} 组件不得直接 import Ring UI，请从 @/components/ui 取控件`,
        );
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

// 2) 检查 src/components/ui/index.ts 导出的控件清单。
const exported = new Set();
const uiIndex = path.join(uiRoot, "index.ts");
if (!fs.existsSync(uiIndex)) {
  errors.push("缺少 src/components/ui/index.ts 控件库出口");
} else {
  const indexed = parse(uiIndex);
  indexed.forEachChild((node) => {
    if (
      ts.isExportDeclaration(node) &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause)
    ) {
      for (const element of node.exportClause.elements) {
        if (!element.isTypeOnly) exported.add(element.name.text);
      }
    }
  });
}

// 3) 控件库外引入的控件必须接线。
const interactionProps = new Set(["href", "to"]);
const isHandlerProp = (name) => /^on[A-Z]/.test(name);

for (const file of sourceFiles) {
  if (isInside(file, uiRoot) || /\.test\.(ts|tsx)$/.test(file)) continue;
  const sf = parse(file);
  const controlImports = new Set();

  const collectImports = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const spec = node.moduleSpecifier.text;
      if (spec === "@/components/ui" || /(^|\/)components\/ui($|\/)/.test(spec)) {
        const named = node.importClause?.namedBindings;
        if (named && ts.isNamedImports(named)) {
          for (const element of named.elements) {
            if (!element.isTypeOnly) controlImports.add(element.name.text);
          }
        }
      }
    }
    ts.forEachChild(node, collectImports);
  };
  collectImports(sf);
  if (controlImports.size === 0) continue;

  const checkJsx = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName;
      if (ts.isIdentifier(tag) && controlImports.has(tag.text)) {
        const wired = node.attributes.properties.some((attribute) => {
          if (!ts.isJsxAttribute(attribute)) return false;
          const name = attribute.name.getText(sf);
          if (interactionProps.has(name) || isHandlerProp(name)) return true;
          return (
            name === "type" &&
            attribute.initializer &&
            ts.isStringLiteral(attribute.initializer) &&
            attribute.initializer.text === "submit"
          );
        });
        if (!wired) {
          errors.push(
            `${rel(file)}:${lineOf(sf, node)} <${tag.text}> 没有接线（需要 onClick/onChange/onSubmit/href/to/type=submit 之一）`,
          );
        }
      }
    }
    ts.forEachChild(node, checkJsx);
  };
  checkJsx(sf);
}

// 4) 控件库外不得使用原生交互控件。
const nativeControls = new Set(["button", "textarea", "input", "select"]);
for (const file of sourceFiles) {
  if (isInside(file, uiRoot) || /\.test\.(ts|tsx)$/.test(file)) continue;
  if (!file.endsWith(".tsx")) continue;
  const sf = parse(file);
  const checkNative = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName;
      if (ts.isIdentifier(tag) && nativeControls.has(tag.text)) {
        errors.push(
          `${rel(file)}:${lineOf(sf, node)} 用了原生 <${tag.text}>，请改用 @/components/ui 里的对应控件`,
        );
      }
    }
    ts.forEachChild(node, checkNative);
  };
  checkNative(sf);
}

if (errors.length > 0) {
  console.error(`ui-contract failed (${errors.length}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `ui-contract ok: ${exported.size} components, ${sourceFiles.length} files`,
);
