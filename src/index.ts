#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import { loadPipelines } from "./parser.js";
import {
  getAllParameters,
  buildDependencyTrees,
  validate,
} from "./analyzer.js";
import {
  displayPipelineList,
  displayPipelineDetails,
  displayDependencyTrees,
  displayParameters,
  displayValidation,
} from "./display.js";

const program = new Command();

program
  .name("adf-inspect")
  .description(
    "CLI tool for inspecting and visualizing Azure Data Factory pipeline JSON files"
  )
  .version("1.0.0")
  .option(
    "--path <dir>",
    "path to directory containing ADF pipeline JSON files",
    "./pipeline"
  );

program
  .command("list")
  .description("List all pipelines with activity count and parameter count")
  .action(async (_opts, cmd) => {
    const dirPath = cmd.parent.opts().path;
    try {
      const pipelines = await loadPipelines(dirPath);
      displayPipelineList(pipelines);
    } catch (err) {
      exitWithError(err);
    }
  });

program
  .command("show <name>")
  .description("Show detailed breakdown of a specific pipeline")
  .action(async (name: string, _opts, cmd) => {
    const dirPath = cmd.parent.opts().path;
    try {
      const pipelines = await loadPipelines(dirPath);
      const pipeline = pipelines.find(
        (p) => p.name.toLowerCase() === name.toLowerCase()
      );
      if (!pipeline) {
        const available = pipelines.map((p) => p.name).join(", ");
        console.error(
          chalk.red(`\nPipeline "${name}" not found.\n`)
        );
        console.error(`Available pipelines: ${available}\n`);
        process.exit(1);
      }
      displayPipelineDetails(pipeline);
    } catch (err) {
      exitWithError(err);
    }
  });

program
  .command("deps")
  .description("Show dependency tree of all pipelines and activities")
  .action(async (_opts, cmd) => {
    const dirPath = cmd.parent.opts().path;
    try {
      const pipelines = await loadPipelines(dirPath);
      const trees = buildDependencyTrees(pipelines);
      displayDependencyTrees(trees);
    } catch (err) {
      exitWithError(err);
    }
  });

program
  .command("params")
  .description("List all parameters across all pipelines")
  .action(async (_opts, cmd) => {
    const dirPath = cmd.parent.opts().path;
    try {
      const pipelines = await loadPipelines(dirPath);
      const params = getAllParameters(pipelines);
      displayParameters(params);
    } catch (err) {
      exitWithError(err);
    }
  });

program
  .command("validate")
  .description("Run static analysis checks on all pipelines")
  .action(async (_opts, cmd) => {
    const dirPath = cmd.parent.opts().path;
    try {
      const pipelines = await loadPipelines(dirPath);
      const issues = validate(pipelines);
      displayValidation(issues);
      if (issues.some((i) => i.severity === "error")) {
        process.exit(1);
      }
    } catch (err) {
      exitWithError(err);
    }
  });

function exitWithError(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  console.error(chalk.red(`\nError: ${message}\n`));
  process.exit(1);
}

program.parse();
