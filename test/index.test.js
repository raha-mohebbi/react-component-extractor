const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { extractComponents, parseArgs } = require("../index");

test("parseArgs accepts custom input, output, and threshold paths", () => {
  const options = parseArgs([
    "--input",
    "src/App.jsx",
    "--output",
    "src/components",
    "--output-source",
    "build/App.jsx",
    "--threshold",
    "12"
  ]);

  assert.equal(options.input, path.resolve("src/App.jsx"));
  assert.equal(options.output, path.resolve("src/components"));
  assert.equal(options.outputSource, path.resolve("build/App.jsx"));
  assert.equal(options.minLines, 12);
});

test("extractComponents writes generated components to a custom directory", t => {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "extractor-"));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));
  const inputFile = path.join(tempDirectory, "src", "App.jsx");
  const outputDirectory = path.join(tempDirectory, "src", "components");
  fs.mkdirSync(path.dirname(inputFile), { recursive: true });

  fs.writeFileSync(
    inputFile,
    `import React from 'react';

export default function App() {
  return (
    <div>
      <h1>One</h1>
      <p>Two</p>
      <p>Three</p>
      <p>Four</p>
      <p>Five</p>
      <p>Six</p>
      <p>Seven</p>
      <p>Eight</p>
    </div>
  );
}
`
  );

  const created = extractComponents({
    input: inputFile,
    output: outputDirectory,
    outputSource: inputFile,
    minLines: 8
  });

  assert.deepEqual(created, ["Div"]);
  assert.equal(
    fs.existsSync(path.join(outputDirectory, "Div.jsx")),
    true
  );

  const updatedSource = fs.readFileSync(inputFile, "utf8");
  assert.match(updatedSource, /import Div from '\.\/components\/Div'/);
  assert.match(updatedSource, /<Div\s*\/>/);
});

test("extractComponents splits named sections and wires dependencies", t => {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "extractor-"));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));
  const inputFile = path.join(tempDirectory, "src", "App.jsx");
  const outputDirectory = path.join(tempDirectory, "src", "components");
  fs.mkdirSync(path.dirname(inputFile), { recursive: true });

  fs.writeFileSync(
    inputFile,
    `import React from 'react';

const MENU_ITEMS = ['Home', 'Orders'];
const formatNumber = value => String(value);

export default function App() {
  const [activeTab, setActiveTab] = React.useState('Home');
  return (
    <div className="app-root">
      <aside className="app-sidebar">
        <h2>Menu</h2>
        {MENU_ITEMS.map(item => (
          <button key={item} onClick={() => setActiveTab(item)}>
            {item}
          </button>
        ))}
        <p>Current section: {activeTab}</p>
        <p>Choose a section from the menu.</p>
      </aside>
      <section className="app-stats">
        <h2>Summary</h2>
        <p>{formatNumber(42)}</p>
        <p>First metric</p>
        <p>Second metric</p>
        <p>Third metric</p>
        <p>Fourth metric</p>
        <p>Fifth metric</p>
        <p>Sixth metric</p>
      </section>
    </div>
  );
}
`
  );

  const created = extractComponents({
    input: inputFile,
    output: outputDirectory,
    outputSource: inputFile,
    minLines: 8
  });

  assert.deepEqual(created, ["Sidebar", "Stats"]);

  const sidebar = fs.readFileSync(
    path.join(outputDirectory, "Sidebar.jsx"),
    "utf8"
  );
  assert.match(sidebar, /function Sidebar\(\{ activeTab, setActiveTab \}\)/);
  assert.match(sidebar, /import \{ MENU_ITEMS \} from '\.\/constants'/);

  const stats = fs.readFileSync(
    path.join(outputDirectory, "Stats.jsx"),
    "utf8"
  );
  assert.match(stats, /import \{ formatNumber \} from '\.\/utils'/);
  assert.match(
    fs.readFileSync(path.join(outputDirectory, "constants.js"), "utf8"),
    /export const MENU_ITEMS/
  );
  assert.match(
    fs.readFileSync(path.join(outputDirectory, "utils.js"), "utf8"),
    /export const formatNumber/
  );

  const updatedSource = fs.readFileSync(inputFile, "utf8");
  assert.match(updatedSource, /<Sidebar activeTab=\{activeTab\} setActiveTab=\{setActiveTab\} \/>/);
  assert.match(updatedSource, /<Stats \/>/);
});

test("extractComponents handles nested sections without overlapping replacements", t => {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "extractor-"));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));
  const inputFile = path.join(tempDirectory, "src", "App.jsx");
  const outputDirectory = path.join(tempDirectory, "src", "components");
  fs.mkdirSync(path.dirname(inputFile), { recursive: true });

  fs.writeFileSync(
    inputFile,
    `import React from 'react';

export default function App() {
  const total = 42;
  return (
    <div className="app-root">
      <section className="app-panel">
        <h2>Panel</h2>
        <div className="app-detail">
          <p>{total}</p>
          <p>Detail one</p>
          <p>Detail two</p>
          <p>Detail three</p>
          <p>Detail four</p>
          <p>Detail five</p>
          <p>Detail six</p>
          <p>Detail seven</p>
        </div>
        <p>Panel footer</p>
      </section>
    </div>
  );
}
`
  );

  const created = extractComponents({
    input: inputFile,
    output: outputDirectory,
    outputSource: inputFile,
    minLines: 8
  });

  assert.deepEqual(created, ["Detail"]);
  assert.equal(fs.existsSync(path.join(outputDirectory, "Panel.jsx")), false);
  assert.match(
    fs.readFileSync(path.join(outputDirectory, "Detail.jsx"), "utf8"),
    /function Detail\(\{ total \}\)/
  );

  const updatedSource = fs.readFileSync(inputFile, "utf8");
  assert.match(updatedSource, /<section className="app-panel">/);
  assert.match(updatedSource, /<Detail total=\{total\} \/>/);
});

test("extractComponents and parseArgs report invalid inputs", t => {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "extractor-"));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));

  assert.throws(() => parseArgs(["--threshold", "0"]), /positive integer/);
  assert.throws(() => parseArgs(["--unknown"]), /Unknown argument/);
  assert.throws(
    () => extractComponents({
      input: path.join(tempDirectory, "Missing.jsx"),
      output: path.join(tempDirectory, "components"),
      outputSource: path.join(tempDirectory, "Output.jsx"),
      minLines: 50
    }),
    /Input file not found/
  );
});
