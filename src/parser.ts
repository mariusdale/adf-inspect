import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export interface AdfParameter {
  type: string;
  defaultValue?: unknown;
}

export interface ActivityDependency {
  activity: string;
  dependencyConditions: string[];
}

export interface DatasetReference {
  referenceName: string;
  type: string;
  parameters?: Record<string, unknown>;
}

export interface LinkedServiceReference {
  referenceName: string;
  type: string;
  parameters?: Record<string, unknown>;
}

export interface Activity {
  name: string;
  type: string;
  dependsOn: ActivityDependency[];
  policy?: {
    timeout?: string;
    retry?: number;
    retryIntervalInSeconds?: number;
    secureOutput?: boolean;
    secureInput?: boolean;
  };
  userProperties?: unknown[];
  typeProperties?: Record<string, unknown>;
  inputs?: DatasetReference[];
  outputs?: DatasetReference[];
  linkedServiceName?: LinkedServiceReference;
}

export interface Pipeline {
  name: string;
  properties: {
    description?: string;
    parameters?: Record<string, AdfParameter>;
    activities: Activity[];
    annotations?: unknown[];
  };
  type: string;
  fileName: string;
}

export async function loadPipelines(dirPath: string): Promise<Pipeline[]> {
  const absPath = resolve(dirPath);
  let entries: string[];

  try {
    entries = await readdir(absPath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      throw new Error(`Directory not found: ${absPath}`);
    }
    if (code === "ENOTDIR") {
      throw new Error(`Not a directory: ${absPath}`);
    }
    throw err;
  }

  const jsonFiles = entries.filter((f) => f.endsWith(".json"));
  if (jsonFiles.length === 0) {
    throw new Error(`No JSON files found in: ${absPath}`);
  }

  const pipelines: Pipeline[] = [];

  for (const file of jsonFiles) {
    const filePath = join(absPath, file);
    let content: string;
    try {
      content = await readFile(filePath, "utf-8");
    } catch {
      console.warn(`Warning: Could not read ${file}, skipping.`);
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      console.warn(`Warning: Invalid JSON in ${file}, skipping.`);
      continue;
    }

    if (!isPipeline(parsed)) {
      continue;
    }

    pipelines.push({ ...parsed, fileName: file });
  }

  if (pipelines.length === 0) {
    throw new Error(
      `No ADF pipeline files found in: ${absPath}\nMake sure the directory contains pipeline JSON files with type "Microsoft.DataFactory/factories/pipelines".`
    );
  }

  return pipelines.sort((a, b) => a.name.localeCompare(b.name));
}

function isPipeline(obj: unknown): obj is Omit<Pipeline, "fileName"> {
  if (typeof obj !== "object" || obj === null) return false;
  const record = obj as Record<string, unknown>;
  return (
    record.type === "Microsoft.DataFactory/factories/pipelines" &&
    typeof record.name === "string" &&
    typeof record.properties === "object" &&
    record.properties !== null &&
    Array.isArray((record.properties as Record<string, unknown>).activities)
  );
}
