import chalk from "chalk";
import Table from "cli-table3";
import type { Pipeline } from "./parser.js";
import type {
  DependencyNode,
  ParameterInfo,
  PipelineTree,
  ValidationIssue,
} from "./analyzer.js";
import {
  getLinkedServices,
  getDatasets,
  getPipelineReferences,
} from "./analyzer.js";

export function displayPipelineList(pipelines: Pipeline[]): void {
  const table = new Table({
    head: [
      chalk.cyan("Pipeline"),
      chalk.cyan("Activities"),
      chalk.cyan("Parameters"),
      chalk.cyan("Description"),
    ],
    style: { head: [] },
  });

  for (const pl of pipelines) {
    const paramCount = Object.keys(pl.properties.parameters ?? {}).length;
    const desc = pl.properties.description
      ? pl.properties.description.substring(0, 60) +
        (pl.properties.description.length > 60 ? "..." : "")
      : chalk.dim("(none)");

    table.push([
      chalk.white.bold(pl.name),
      String(pl.properties.activities.length),
      String(paramCount),
      desc,
    ]);
  }

  console.log(
    chalk.bold(`\nFound ${pipelines.length} pipeline(s):\n`)
  );
  console.log(table.toString());
  console.log();
}

export function displayPipelineDetails(pipeline: Pipeline): void {
  console.log(chalk.bold.cyan(`\n Pipeline: ${pipeline.name}\n`));

  if (pipeline.properties.description) {
    console.log(chalk.dim(`  ${pipeline.properties.description}\n`));
  }

  // Parameters
  const params = pipeline.properties.parameters ?? {};
  const paramEntries = Object.entries(params);
  if (paramEntries.length > 0) {
    console.log(chalk.bold.yellow("  Parameters:"));
    const paramTable = new Table({
      head: [
        chalk.cyan("Name"),
        chalk.cyan("Type"),
        chalk.cyan("Default"),
      ],
      style: { head: [], "padding-left": 4 },
    });
    for (const [name, param] of paramEntries) {
      paramTable.push([
        name,
        param.type,
        param.defaultValue !== undefined
          ? chalk.green(String(param.defaultValue))
          : chalk.dim("(none)"),
      ]);
    }
    console.log(paramTable.toString());
    console.log();
  }

  // Activities
  const activities = pipeline.properties.activities;
  if (activities.length > 0) {
    console.log(chalk.bold.yellow("  Activities:"));
    const actTable = new Table({
      head: [
        chalk.cyan("Name"),
        chalk.cyan("Type"),
        chalk.cyan("Depends On"),
      ],
      style: { head: [], "padding-left": 4 },
    });
    for (const act of activities) {
      const deps =
        act.dependsOn.length > 0
          ? act.dependsOn
              .map(
                (d) =>
                  `${d.activity} [${d.dependencyConditions.join(",")}]`
              )
              .join("\n")
          : chalk.dim("(root)");
      actTable.push([act.name, chalk.magenta(act.type), deps]);
    }
    console.log(actTable.toString());
    console.log();
  }

  // Linked Services
  const linkedServices = getLinkedServices(pipeline);
  if (linkedServices.length > 0) {
    console.log(chalk.bold.yellow("  Linked Services:"));
    for (const ls of linkedServices) {
      console.log(`    ${chalk.blue("•")} ${ls}`);
    }
    console.log();
  }

  // Datasets
  const datasets = getDatasets(pipeline);
  if (datasets.length > 0) {
    console.log(chalk.bold.yellow("  Datasets:"));
    for (const ds of datasets) {
      console.log(`    ${chalk.blue("•")} ${ds}`);
    }
    console.log();
  }

  // Pipeline References
  const pipelineRefs = getPipelineReferences(pipeline);
  if (pipelineRefs.length > 0) {
    console.log(chalk.bold.yellow("  Referenced Pipelines:"));
    for (const ref of pipelineRefs) {
      console.log(`    ${chalk.blue("→")} ${ref}`);
    }
    console.log();
  }
}

export function displayDependencyTrees(trees: PipelineTree[]): void {
  console.log(chalk.bold("\n Pipeline Dependency Trees\n"));

  for (const tree of trees) {
    console.log(chalk.bold.cyan(`  ${tree.pipeline}`));

    if (tree.roots.length === 0) {
      console.log(chalk.dim("    (no activities)"));
      console.log();
      continue;
    }

    // Show parallel roots
    for (let i = 0; i < tree.roots.length; i++) {
      const isLast = i === tree.roots.length - 1;
      renderNode(tree.roots[i], "  ", isLast, tree.roots.length > 1);
    }
    console.log();
  }
}

function renderNode(
  node: DependencyNode,
  prefix: string,
  isLast: boolean,
  isParallelGroup: boolean
): void {
  const connector = isLast ? "└── " : "├── ";
  const parallelTag =
    isParallelGroup && node.isParallel ? chalk.dim(" ║") : "";
  const typeLabel = chalk.dim(`[${node.type}]`);

  console.log(
    `${prefix}${connector}${chalk.white.bold(node.name)} ${typeLabel}${parallelTag}`
  );

  const childPrefix = prefix + (isLast ? "    " : "│   ");

  for (let i = 0; i < node.children.length; i++) {
    const childIsLast = i === node.children.length - 1;
    renderNode(
      node.children[i],
      childPrefix,
      childIsLast,
      node.children.length > 1
    );
  }
}

export function displayParameters(params: ParameterInfo[]): void {
  if (params.length === 0) {
    console.log(chalk.dim("\nNo parameters found across pipelines.\n"));
    return;
  }

  const table = new Table({
    head: [
      chalk.cyan("Pipeline"),
      chalk.cyan("Parameter"),
      chalk.cyan("Type"),
      chalk.cyan("Default"),
    ],
    style: { head: [] },
  });

  for (const p of params) {
    table.push([
      p.pipeline,
      p.name,
      p.type,
      p.hasDefault ? chalk.green(p.defaultValue) : chalk.red("(required)"),
    ]);
  }

  console.log(
    chalk.bold(
      `\nFound ${params.length} parameter(s) across pipelines:\n`
    )
  );
  console.log(table.toString());
  console.log();
}

export function displayValidation(issues: ValidationIssue[]): void {
  if (issues.length === 0) {
    console.log(
      chalk.green.bold("\n All checks passed! No issues found.\n")
    );
    return;
  }

  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");

  console.log(chalk.bold("\n Validation Results\n"));

  if (errors.length > 0) {
    console.log(chalk.red.bold(`  ${errors.length} error(s):`));
    for (const err of errors) {
      console.log(
        `    ${chalk.red("✖")} ${chalk.dim(`[${err.pipeline}]`)} ${err.message}`
      );
    }
    console.log();
  }

  if (warnings.length > 0) {
    console.log(chalk.yellow.bold(`  ${warnings.length} warning(s):`));
    for (const warn of warnings) {
      console.log(
        `    ${chalk.yellow("⚠")} ${chalk.dim(`[${warn.pipeline}]`)} ${warn.message}`
      );
    }
    console.log();
  }

  const summary = [];
  if (errors.length > 0) summary.push(chalk.red(`${errors.length} errors`));
  if (warnings.length > 0)
    summary.push(chalk.yellow(`${warnings.length} warnings`));
  console.log(`  Total: ${summary.join(", ")}\n`);
}
