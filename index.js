const fs = require("fs");
const path = require("path");
const parser = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const generator = require("@babel/generator").default;

function parseArgs(argv) {
  const options = {
    input: path.join(__dirname, "example", "app.jsx"),
    output: path.join(__dirname),
    outputSource: null,
    minLines: 50
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") {
      return { ...options, help: true };
    }

    if (argument === "--input" || argument === "-i") {
      options.input = argv[++index];
    } else if (argument === "--output" || argument === "-o") {
      options.output = argv[++index];
    } else if (argument === "--output-source" || argument === "-s") {
      options.outputSource = argv[++index];
    } else if (argument === "--threshold" || argument === "-t") {
      options.minLines = Number(argv[++index]);
    } else if (!argument.startsWith("-") && index === 0) {
      options.input = argument;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  if (!options.input) throw new Error("Input path is required.");
  if (!options.output) throw new Error("Output directory is required.");
  if (!Number.isInteger(options.minLines) || options.minLines < 1) {
    throw new Error("Threshold must be a positive integer.");
  }

  options.input = path.resolve(options.input);
  options.output = path.resolve(options.output);
  options.outputSource = path.resolve(options.outputSource || options.input);
  return options;
}

function printHelp() {
  console.log(`Usage:
  node index.js [input] [options]

Options:
  -i, --input <path>          JSX file to analyze
  -o, --output <directory>    Directory for generated component files
  -s, --output-source <path>  Modified source file (default: input)
  -t, --threshold <lines>     Minimum JSX element size (default: 50)
  -h, --help                  Show this help
`);
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function toImportSpecifier(fromFile, componentFile) {
  let relativePath = path
    .relative(path.dirname(fromFile), componentFile)
    .replace(/\\/g, "/");

  if (!relativePath.startsWith(".")) {
    relativePath = `./${relativePath}`;
  }
  return relativePath.replace(/\.(jsx|js)$/, "");
}

function getLineCount(node) {
  return node.loc.end.line - node.loc.start.line + 1;
}

function getClassName(node) {
  const attribute = node.openingElement.attributes.find(item =>
    item.type === "JSXAttribute" &&
    item.name.type === "JSXIdentifier" &&
    item.name.name === "className" &&
    item.value &&
    item.value.type === "StringLiteral"
  );
  return attribute ? attribute.value.value : "";
}

function containsElement(node, elementName) {
  if (node.type === "JSXElement" &&
      node.openingElement.name.type === "JSXIdentifier" &&
      node.openingElement.name.name === elementName) {
    return true;
  }
  return (node.children || []).some(child =>
    child.type === "JSXElement" && containsElement(child, elementName)
  );
}

function getComponentName(node, usedNames) {
  const aliases = {
    "modal-backdrop": "ConfirmationModal",
    "grid-2": "DashboardGrid",
    "cards-row": "BankCards",
    "table": "OrdersTable",
    stats: "Stats",
    toast: "Toast"
  };
  const semanticTags = {
    aside: "Sidebar",
    header: "Header",
    footer: "Footer",
    nav: "Navigation",
    form: "Form",
    table: "Table",
    section: "Section"
  };
  const classToken = getClassName(node)
    .split(/\s+/)
    .find(token => token && !token.startsWith("active"));
  const normalizedToken = classToken
    ? classToken.replace(/^(zs|app|ui)-/, "")
    : "";
  const inferredCardName = normalizedToken === "card"
    ? containsElement(node, "svg")
      ? "Chart"
      : containsElement(node, "table")
        ? "OrdersTable"
        : containsElement(node, "form")
          ? "Form"
          : null
    : null;
  const baseName = aliases[normalizedToken] || inferredCardName ||
    (normalizedToken
      ? normalizedToken.split(/[^a-zA-Z0-9]+/).map(capitalize).join("")
      : semanticTags[node.openingElement.name.name] ||
        (node.openingElement.name.type === "JSXIdentifier"
          ? capitalize(node.openingElement.name.name)
          : "ExtractedSection"));

  let name = baseName || "ExtractedSection";
  let suffix = 2;
  while (usedNames.has(name)) {
    name = `${baseName}${suffix++}`;
  }
  usedNames.add(name);
  return name;
}

function getTopLevelDeclaration(binding) {
  if (!binding.scope.path.isProgram()) return null;

  let declarationPath = binding.path;
  if (declarationPath.isVariableDeclarator()) {
    if (declarationPath.node.id.type !== "Identifier" ||
        declarationPath.parentPath.node.kind !== "const" ||
        declarationPath.parentPath.node.declarations.length !== 1) {
      return null;
    }
    declarationPath = declarationPath.parentPath;
  } else if (!declarationPath.isFunctionDeclaration()) {
    return null;
  }

  if (declarationPath.parentPath.isExportDefaultDeclaration()) return null;
  if (declarationPath.parentPath.isExportNamedDeclaration()) {
    declarationPath = declarationPath.parentPath;
  }
  return declarationPath;
}

function isUtilityDeclaration(declarationPath) {
  if (declarationPath.isFunctionDeclaration()) return true;
  const declaration = declarationPath.isExportNamedDeclaration()
    ? declarationPath.node.declaration
    : declarationPath.node;
  return declaration.type === "VariableDeclaration" &&
    declaration.declarations.every(item =>
      item.init &&
      (item.init.type === "ArrowFunctionExpression" ||
        item.init.type === "FunctionExpression")
    );
}

function referencedNamesInNode(node) {
  const wrapped = parser.parse(generator(node).code, {
    sourceType: "module",
    plugins: ["jsx"]
  });
  const names = new Set();
  traverse(wrapped, {
    ReferencedIdentifier(identifierPath) {
      names.add(identifierPath.node.name);
    }
  });
  return names;
}

function addSharedImports(ast, names, filePath, sharedFiles) {
  const grouped = new Map();
  for (const name of names) {
    const category = sharedFiles.utils.has(name) ? "utils" : "constants";
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category).push(name);
  }

  for (const [category, importedNames] of grouped) {
    const specifier = toImportSpecifier(
      filePath,
      path.join(path.dirname(sharedFiles.constantsPath), `${category}.js`)
    );
    const statement = parser.parse(
      `import { ${importedNames.join(", ")} } from '${specifier}';`,
      { sourceType: "module", plugins: ["jsx"] }
    ).program.body[0];
    ast.program.body.unshift(statement);
  }
}

function extractComponents(options) {
  if (!fs.existsSync(options.input)) {
    throw new Error(`Input file not found: ${options.input}`);
  }

  const code = fs.readFileSync(options.input, "utf8");
  const ast = parser.parse(code, {
    sourceType: "module",
    plugins: ["jsx"]
  });

  fs.mkdirSync(options.output, { recursive: true });
  fs.mkdirSync(path.dirname(options.outputSource), { recursive: true });

  const createdComponents = [];
  const usedNames = new Set();
  let rootPath;
  let programPath;

  traverse(ast, {
    Program(nodePath) {
      programPath = nodePath;
    },
    JSXElement(nodePath) {
      if (!rootPath && nodePath.parent.type !== "JSXElement") {
        rootPath = nodePath;
      }
    }
  });

  if (!rootPath || getLineCount(rootPath.node) < options.minLines) {
    console.log("No JSX element met the extraction threshold.");
    return createdComponents;
  }

  const minimumSectionLines = Math.max(10, Math.min(options.minLines, 30));
  const alwaysExtractClasses = new Set([
    "zs-sidebar",
    "zs-header",
    "zs-stats",
    "zs-footer",
    "zs-toast",
    "zs-modal-backdrop"
  ]);
  const eligibleSections = [];
  rootPath.traverse({
    JSXElement(nodePath) {
      const classNames = getClassName(nodePath.node).split(/\s+/);
      const alwaysExtract = classNames.some(className =>
        alwaysExtractClasses.has(className)
      );
      if (getLineCount(nodePath.node) < minimumSectionLines &&
          !alwaysExtract &&
          nodePath.node.openingElement.name.name !== "footer") return;
      if (classNames.includes("zs-header-actions")) return;
      if (!getClassName(nodePath.node) &&
          !["aside", "header", "footer", "nav", "form", "table", "section"]
            .includes(nodePath.node.openingElement.name.name)) {
        return;
      }
      eligibleSections.push(nodePath);
    }
  });

  let sections = eligibleSections.filter(candidate =>
    !eligibleSections.some(other =>
      other !== candidate &&
      other.node.start > candidate.node.start &&
      other.node.end < candidate.node.end
    )
  );
  if (sections.length === 0) sections = [rootPath];

  const sharedByCategory = { constants: new Map(), utils: new Map() };
  const sharedNames = new Set();
  const sharedDeclarationPaths = new Set();

  function collectShared(name, binding, visiting, includedNames) {
    const declarationPath = getTopLevelDeclaration(binding);
    if (!declarationPath) return false;
    const key = declarationPath.node.start;
    if (sharedDeclarationPaths.has(key)) {
      includedNames.add(name);
      return true;
    }
    if (visiting.has(key)) {
      includedNames.add(name);
      return true;
    }
    visiting.add(key);

    const namesInDeclaration = referencedNamesInNode(declarationPath.node);
    const dependencies = [];
    for (const dependencyName of namesInDeclaration) {
      const dependency = programPath.scope.getBinding(dependencyName);
      if (!dependency || dependency === binding) continue;
      if (dependency.path.isImportSpecifier() ||
          dependency.path.isImportDefaultSpecifier() ||
          dependency.path.isImportNamespaceSpecifier()) {
        return false;
      }
      const dependencyDeclaration = getTopLevelDeclaration(dependency);
      if (dependencyDeclaration && !collectShared(
        dependencyName,
        dependency,
        visiting,
        includedNames
      )) {
        return false;
      }
      if (dependencyDeclaration) dependencies.push(dependencyName);
    }

    const category = isUtilityDeclaration(declarationPath)
      ? "utils"
      : "constants";
    sharedByCategory[category].set(key, declarationPath);
    sharedDeclarationPaths.add(key);
    sharedNames.add(name);
    includedNames.add(name);
    for (const dependencyName of dependencies) sharedNames.add(dependencyName);
    visiting.delete(key);
    return true;
  }

  const sectionData = sections.map(section => {
    const dependencies = new Set();
    const sharedDependencies = new Set();
    section.traverse({
      ReferencedIdentifier(identifierPath) {
        const name = identifierPath.node.name;
        const binding = identifierPath.scope.getBinding(name);
        if (!binding) return;

        const bindingStart = binding.identifier && binding.identifier.start;
        const isLocalToSection = bindingStart !== undefined &&
          bindingStart >= section.node.start &&
          bindingStart <= section.node.end;
        if (isLocalToSection) return;

        if (collectShared(name, binding, new Set(), sharedDependencies)) return;
        dependencies.add(name);
      },
      JSXOpeningElement(openingPath) {
        const nameNode = openingPath.node.name;
        if (nameNode.type !== "JSXIdentifier" ||
            !/^[A-Z]/.test(nameNode.name)) return;
        const binding = openingPath.scope.getBinding(nameNode.name);
        if (!binding) return;
        const bindingStart = binding.identifier && binding.identifier.start;
        if (bindingStart >= section.node.start &&
            bindingStart <= section.node.end) return;
        if (!collectShared(
          nameNode.name,
          binding,
          new Set(),
          sharedDependencies
        )) {
          dependencies.add(nameNode.name);
        }
      }
    });
    return { section, dependencies, sharedDependencies };
  });

  const sharedFiles = {
    constants: new Set(),
    utils: new Set(),
    constantsPath: path.join(options.output, "constants.js")
  };
  for (const [category, declarations] of Object.entries(sharedByCategory)) {
    if (declarations.size === 0) continue;
    const declarationCode = Array.from(declarations.values())
      .sort((left, right) => left.node.start - right.node.start)
      .map(declarationPath => {
        const isExported = declarationPath.isExportNamedDeclaration();
        const source = generator(declarationPath.node).code;
        return isExported ? source : `export ${source}`;
      })
      .join("\n\n");
    const sharedPath = path.join(options.output, `${category}.js`);
    fs.writeFileSync(sharedPath, `${declarationCode}\n`);

    for (const name of sharedNames) {
        const binding = programPath.scope.getBinding(name);
      const declarationPath = binding && getTopLevelDeclaration(binding);
      if (declarationPath &&
          isUtilityDeclaration(declarationPath) === (category === "utils")) {
        sharedFiles[category].add(name);
      }
    }
  }

  const removedDeclarations = new Set();
  for (const name of sharedNames) {
    const binding = programPath.scope.getBinding(name);
    const declarationPath = binding && getTopLevelDeclaration(binding);
    if (declarationPath) removedDeclarations.add(declarationPath);
  }
  for (const declarationPath of removedDeclarations) {
    declarationPath.remove();
  }

  if (sharedNames.size > 0) {
    addSharedImports(ast, sharedNames, options.outputSource, {
      ...sharedFiles,
      constantsPath: path.join(options.output, "constants.js")
    });
  }

  for (const { section, dependencies, sharedDependencies } of sectionData) {
    const componentName = getComponentName(section.node, usedNames);
    const componentFile = path.join(options.output, `${componentName}.jsx`);
    const dependencyNames = Array.from(dependencies).sort();
    const props = dependencyNames.length
      ? `{ ${dependencyNames.join(", ")} }`
      : "";
    const propImports = Array.from(sharedDependencies)
      .filter(name => sharedFiles.constants.has(name))
      .sort();
    const functionImports = Array.from(sharedDependencies)
      .filter(name => sharedFiles.utils.has(name))
      .sort();
    const sharedImports = [];
    if (propImports.length > 0) {
      sharedImports.push(`import { ${propImports.join(", ")} } from './constants';`);
    }
    if (functionImports.length > 0) {
      sharedImports.push(`import { ${functionImports.join(", ")} } from './utils';`);
    }
    const jsxCode = generator(section.node).code;
    const componentCode = `import React from 'react';
${sharedImports.length ? `${sharedImports.join("\n")}\n` : ""}
export default function ${componentName}(${props}) {
  return (
    ${jsxCode}
  );
}
`;
    fs.writeFileSync(componentFile, componentCode);
    createdComponents.push(componentName);

    const attributes = dependencyNames.map(name => `${name}={${name}}`).join(" ");
    const replacement = parser.parse(
      `<${componentName}${attributes ? ` ${attributes}` : ""} />`,
      { sourceType: "module", plugins: ["jsx"] }
    ).program.body[0].expression;
    section.replaceWith(replacement);

    const importSpecifier = toImportSpecifier(
      options.outputSource,
      componentFile
    );
    const importStatement = parser.parse(
      `import ${componentName} from '${importSpecifier}';`,
      { sourceType: "module", plugins: ["jsx"] }
    ).program.body[0];
    ast.program.body.unshift(importStatement);
  }

  const { code: outputCode } = generator(ast, { quotes: "single" });
  fs.writeFileSync(options.outputSource, outputCode);
  console.log(`main file updated: ${options.outputSource}`);
  return createdComponents;
}

if (require.main === module) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      printHelp();
    } else {
      extractComponents(options);
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = {
  extractComponents,
  parseArgs,
  toImportSpecifier
};
