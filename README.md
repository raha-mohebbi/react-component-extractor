# React Component Extractor

A lightweight JavaScript tool that analyzes React JSX files and automatically extracts large JSX elements into separate component files using Babel's AST utilities.

## Overview

As React components grow, their JSX structures can become difficult to read and maintain. React Component Extractor helps identify large JSX elements and extract them into separate React component files.

The tool parses JSX code into an Abstract Syntax Tree (AST), traverses the tree to find large JSX elements, generates new component files, and updates the original source file to use the extracted components.

## Features

- **AST-Based Analysis:** Parses and traverses JSX using Babel.
- **Automatic Component Extraction:** Identifies JSX elements that meet a configurable minimum line count.
- **Component File Generation:** Creates separate `.jsx` files for extracted elements.
- **Automatic Imports:** Adds import statements for generated components.
- **Source Code Updates:** Replaces extracted JSX elements in the original file.
- **Configurable Threshold:** Uses a default minimum of 50 source lines.
- **Dependency Detection:** Passes component-local values and handlers as props and shares eligible top-level constants and helpers.
- **Semantic Names and Nested JSX:** Uses JSX tags and static class names to name components, and selects non-overlapping nested sections.
- **Command-Line Options:** Supports custom input, output, transformed-source, and threshold paths.
- **Validation and Errors:** Reports invalid options and missing inputs, with automated tests via `npm test`.

## Tech Stack

- JavaScript
- Node.js
- React JSX
- `@babel/parser`
- `@babel/traverse`
- `@babel/generator`

## Project Structure

```text
react-component-extractor/
├── example/
│   └── app.jsx
├── index.js
├── package.json
├── package-lock.json
└── README.md
```

Extracted component files are generated in the project root directory when the script runs.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/)
- npm

### Installation

Clone the repository:

```bash
git clone https://github.com/raha-mohebbi/react-component-extractor.git
```

Navigate to the project directory:

```bash
cd react-component-extractor
```

Install dependencies:

```bash
npm install
```

## Usage

The script currently processes `example/app.jsx` by default.

1. Add the JSX code you want to analyze to `example/app.jsx`.
2. Run the extractor:

```bash
node index.js
```

3. Check the output directory for generated component files.
4. Review the updated source file.

**Note:** By default, the script modifies `example/app.jsx` in place. Back up your source or provide `--output-source` to preserve the original.

## Configuration

Use command-line options to specify custom input and output paths:

```bash
node index.js --input src/App.jsx --output src/components --threshold 50
```

Available options:

- `-i, --input <path>`: JSX file to analyze. Defaults to `example/app.jsx`.
- `-o, --output <directory>`: Directory for extracted component files. Defaults to the project root.
- `-s, --output-source <path>`: Modified source file. Defaults to the input file.
- `-t, --threshold <lines>`: Minimum source lines a JSX element must span. Defaults to `50`.
- `-h, --help`: Show CLI help.

The input file can also be passed as the first positional argument:

```bash
node index.js src/App.jsx --output src/components
```

## How It Works

1. Reads the source JSX file and parses it into a Babel AST.
2. Finds a large JSX root, then looks for sizeable semantic sections such as elements with a `className`, `aside`, `header`, or `section`.
3. Extracts the deepest eligible sections into separately named component files.
4. Passes references to component-local state and handlers as props.
5. Moves referenced top-level constants and pure helper functions into generated `constants.js` and `utils.js` files.
6. Replaces extracted sections with component instances and updates imports in the output source.

## Current Limitations

- Section discovery is heuristic: it relies on source line counts, static `className` values, and common semantic tags; it does not understand design intent.
- Component-local state and handlers stay in their original owner and are passed to extracted components as props rather than being relocated.
- Review generated imports and component boundaries before using the output in production.
- The output source is modified in place by default; use `--output-source` to write the transformed source elsewhere.

## Future Improvements

- Improve section naming and extraction heuristics for dynamic class names and project-specific conventions.
- Add end-to-end rendering tests in a React application.

## Contributing

Contributions, suggestions, and bug reports are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Open a pull request.

## License

This project currently specifies the ISC license in `package.json`.

## Author

**Raha Mohebi**

[GitHub](https://github.com/raha-mohebbi)
