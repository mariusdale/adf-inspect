# adf-inspect

A CLI tool for inspecting and visualizing Azure Data Factory pipeline JSON files.

Quickly list pipelines, inspect activities, view dependency trees, audit parameters, and run static analysis — all from your terminal, with no Azure credentials needed.

## Installation

```bash
# Clone and install globally
git clone https://github.com/your-username/adf-inspect.git
cd adf-inspect
npm install
npm run build
npm link

# Or install directly from npm (once published)
npm install -g adf-inspect
```

## Quickstart

```bash
# Point at your ADF pipeline directory
adf-inspect --path ./adf/pipeline list

# Or use the default path (./pipeline)
adf-inspect list
```

## Commands

### `list` — List all pipelines

```bash
adf-inspect --path ./adf/pipeline list
```

Shows a table of all pipelines with activity count, parameter count, and description.

```
Found 12 pipeline(s):

┌──────────────────────────────┬────────────┬────────────┬──────────────────────────────┐
│ Pipeline                     │ Activities │ Parameters │ Description                  │
├──────────────────────────────┼────────────┼────────────┼──────────────────────────────┤
│ PL_Master                    │ 11         │ 8          │ Master orchestration pipe... │
│ PL_Copy_Customer             │ 1          │ 7          │ Full reload with upsert...   │
└──────────────────────────────┴────────────┴────────────┴──────────────────────────────┘
```

### `show <name>` — Inspect a pipeline

```bash
adf-inspect --path ./adf/pipeline show PL_Master
```

Displays a detailed breakdown including:
- All activities with type and dependencies
- All parameters with types and default values
- Linked services and datasets referenced
- Referenced child pipelines

### `deps` — Dependency tree

```bash
adf-inspect --path ./adf/pipeline deps
```

Renders an ASCII dependency tree showing parallel vs sequential execution:

```
PL_Master
  └── If_FullReload [IfCondition]
      ├── Copy_Dim_Customer [ExecutePipeline] ║
      ├── Copy_Dim_Product [ExecutePipeline] ║
      ├── Copy_Dim_Region [ExecutePipeline] ║
      └── Copy_Dim_Campaign [ExecutePipeline] ║
          ├── Copy_Fact_Orders [ExecutePipeline] ║
          └── Copy_Fact_Invoices [ExecutePipeline] ║
```

Activities marked with `║` run in parallel at that level.

### `params` — All parameters

```bash
adf-inspect --path ./adf/pipeline params
```

Lists all parameters across every pipeline — useful for verifying multi-customer parameterization:

```
┌──────────────────┬─────────────────────┬────────┬──────────────────────┐
│ Pipeline         │ Parameter           │ Type   │ Default              │
├──────────────────┼─────────────────────┼────────┼──────────────────────┤
│ PL_Master        │ SourceServerName    │ String │ my-server.db.net     │
│ PL_Master        │ CustomerID          │ String │ ACME                 │
│ PL_Copy_Customer │ SourceServerName    │ String │ (required)           │
└──────────────────┴─────────────────────┴────────┴──────────────────────┘
```

### `validate` — Static analysis

```bash
adf-inspect --path ./adf/pipeline validate
```

Catches common issues:
- Missing activity dependencies
- Circular dependencies
- Missing pipeline references
- Parameters without default values
- Activities with no retry policy or failure handler

```
Validation Results

  2 error(s):
    ✖ [PL_Broken] Activity "Step2" depends on "Step0" which does not exist
    ✖ [PL_Broken] Circular dependency detected involving: A, B

  3 warning(s):
    ⚠ [PL_Copy_Customer] Parameter "SourceServerName" has no default value
    ⚠ [PL_Master] Activity "Copy_Dim_Customer" has no retry policy and no failure handler
```

## Options

| Option       | Description                              | Default      |
|--------------|------------------------------------------|--------------|
| `--path`     | Path to ADF pipeline JSON directory      | `./pipeline` |
| `--version`  | Show version number                      |              |
| `--help`     | Show help                                |              |

## Project Structure

```
adf-inspect/
├── src/
│   ├── index.ts      # CLI entry point (commander setup)
│   ├── parser.ts     # Reads + parses ADF pipeline JSON files
│   ├── analyzer.ts   # Dependency resolution, validation logic
│   └── display.ts    # Terminal formatting and output
├── examples/
│   ├── PL_Master.json
│   └── PL_Copy_Customer.json
├── package.json
├── tsconfig.json
└── README.md
```

## How it works

adf-inspect reads JSON files from the specified directory and filters for ADF pipeline files (those with `type: "Microsoft.DataFactory/factories/pipelines"`). This means you can point it at a directory containing pipelines, datasets, and linked services — it will only pick up the pipelines.

## License

MIT

<!-- Screenshot placeholder: Add a terminal screenshot showing adf-inspect output -->
