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
│   └── App.jsx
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

The script currently processes `example/App.jsx` by default.

1. Add the JSX code you want to analyze to `example/App.jsx`.
2. Run the extractor:

```bash
node index.js
```

3. Check the project root for generated component files.
4. Review the updated `example/App.jsx`.

**Note:** The script modifies the original `example/App.jsx` file directly. Back up your code or commit your changes before running it.

## Configuration

The extraction threshold is defined in `index.js`:

```javascript
const MIN_LINES = 50;
```

Change this value to control the minimum number of source lines an eligible JSX element must span.

## How It Works

1. Reads the source JSX file.
2. Parses the code into a Babel AST.
3. Traverses the AST to identify eligible JSX elements.
4. Generates a new React component for each selected element.
5. Writes the generated component to a separate `.jsx` file.
6. Replaces the original JSX element with the generated component.
7. Adds an import statement to the original file.
8. Writes the modified source code back to disk.

## Current Limitations

- The input file path is hardcoded to `example/App.jsx`.
- Extraction is based on source line count rather than component complexity.
- Variables, props, and state referenced by extracted JSX are not automatically passed to the new component.
- The script modifies the source file in place.
- Automated tests and command-line configuration are not currently implemented.
- Generated code may require manual adjustments before it can run correctly.

## Future Improvements

- Support custom input and output paths.
- Automatically detect dependencies and pass required props.
- Improve component naming and nested JSX handling.
- Add command-line configuration.
- Add automated tests and error handling.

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
