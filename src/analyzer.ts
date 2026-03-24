import type { Activity, Pipeline } from "./parser.js";

export interface ValidationIssue {
  pipeline: string;
  severity: "error" | "warning";
  message: string;
}

export interface DependencyNode {
  name: string;
  type: string;
  children: DependencyNode[];
  isParallel: boolean;
}

export interface PipelineTree {
  pipeline: string;
  roots: DependencyNode[];
}

export interface ParameterInfo {
  pipeline: string;
  name: string;
  type: string;
  defaultValue: string;
  hasDefault: boolean;
}

export function getAllParameters(pipelines: Pipeline[]): ParameterInfo[] {
  const params: ParameterInfo[] = [];
  for (const pl of pipelines) {
    const plParams = pl.properties.parameters ?? {};
    for (const [name, param] of Object.entries(plParams)) {
      params.push({
        pipeline: pl.name,
        name,
        type: param.type,
        defaultValue:
          param.defaultValue !== undefined
            ? String(param.defaultValue)
            : "(none)",
        hasDefault: param.defaultValue !== undefined,
      });
    }
  }
  return params;
}

export function buildDependencyTrees(pipelines: Pipeline[]): PipelineTree[] {
  return pipelines.map((pl) => {
    const activities = pl.properties.activities;
    const activityMap = new Map<string, Activity>();
    for (const act of activities) {
      activityMap.set(act.name, act);
    }

    // Find root activities (no dependencies)
    const roots = activities.filter((a) => a.dependsOn.length === 0);

    // Build tree recursively
    const visited = new Set<string>();
    function buildNode(activity: Activity): DependencyNode {
      visited.add(activity.name);
      // Find activities that depend on this one
      const dependents = activities.filter((a) =>
        a.dependsOn.some((d) => d.activity === activity.name)
      );

      // Group dependents: if multiple activities share the exact same set of
      // dependencies, they run in parallel
      const children: DependencyNode[] = [];
      for (const dep of dependents) {
        if (!visited.has(dep.name)) {
          children.push(buildNode(dep));
        }
      }

      // Determine if children are parallel (multiple children from same parent)
      return {
        name: activity.name,
        type: activity.type,
        children,
        isParallel: false,
      };
    }

    const rootNodes: DependencyNode[] = [];
    for (const root of roots) {
      if (!visited.has(root.name)) {
        rootNodes.push(buildNode(root));
      }
    }

    // Mark parallel: roots with same level are parallel
    if (rootNodes.length > 1) {
      for (const node of rootNodes) {
        node.isParallel = true;
      }
    }

    // Mark children as parallel where siblings exist
    function markParallel(node: DependencyNode): void {
      if (node.children.length > 1) {
        for (const child of node.children) {
          child.isParallel = true;
        }
      }
      for (const child of node.children) {
        markParallel(child);
      }
    }
    for (const root of rootNodes) {
      markParallel(root);
    }

    return { pipeline: pl.name, roots: rootNodes };
  });
}

export function getLinkedServices(pipeline: Pipeline): string[] {
  const services = new Set<string>();
  for (const activity of pipeline.properties.activities) {
    if (activity.linkedServiceName) {
      services.add(activity.linkedServiceName.referenceName);
    }
    // Check nested activities (e.g., inside IfCondition)
    collectLinkedServicesFromTypeProperties(activity.typeProperties, services);
  }
  return [...services].sort();
}

function collectLinkedServicesFromTypeProperties(
  obj: unknown,
  services: Set<string>
): void {
  if (typeof obj !== "object" || obj === null) return;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      collectLinkedServicesFromTypeProperties(item, services);
    }
    return;
  }
  const record = obj as Record<string, unknown>;
  if (
    record.linkedServiceName &&
    typeof record.linkedServiceName === "object"
  ) {
    const ls = record.linkedServiceName as Record<string, unknown>;
    if (typeof ls.referenceName === "string") {
      services.add(ls.referenceName);
    }
  }
  for (const value of Object.values(record)) {
    collectLinkedServicesFromTypeProperties(value, services);
  }
}

export function getDatasets(pipeline: Pipeline): string[] {
  const datasets = new Set<string>();
  for (const activity of pipeline.properties.activities) {
    if (activity.inputs) {
      for (const input of activity.inputs) {
        datasets.add(input.referenceName);
      }
    }
    if (activity.outputs) {
      for (const output of activity.outputs) {
        datasets.add(output.referenceName);
      }
    }
    // Check nested activities
    collectDatasetsFromTypeProperties(activity.typeProperties, datasets);
  }
  return [...datasets].sort();
}

function collectDatasetsFromTypeProperties(
  obj: unknown,
  datasets: Set<string>
): void {
  if (typeof obj !== "object" || obj === null) return;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      collectDatasetsFromTypeProperties(item, datasets);
    }
    return;
  }
  const record = obj as Record<string, unknown>;
  if (record.inputs && Array.isArray(record.inputs)) {
    for (const input of record.inputs as Record<string, unknown>[]) {
      if (typeof input.referenceName === "string") {
        datasets.add(input.referenceName);
      }
    }
  }
  if (record.outputs && Array.isArray(record.outputs)) {
    for (const output of record.outputs as Record<string, unknown>[]) {
      if (typeof output.referenceName === "string") {
        datasets.add(output.referenceName);
      }
    }
  }
  for (const value of Object.values(record)) {
    collectDatasetsFromTypeProperties(value, datasets);
  }
}

export function getPipelineReferences(pipeline: Pipeline): string[] {
  const refs = new Set<string>();
  for (const activity of pipeline.properties.activities) {
    if (activity.type === "ExecutePipeline" && activity.typeProperties) {
      const tp = activity.typeProperties as Record<string, unknown>;
      const plRef = tp.pipeline as Record<string, unknown> | undefined;
      if (plRef && typeof plRef.referenceName === "string") {
        refs.add(plRef.referenceName);
      }
    }
    // Check nested
    collectPipelineRefsFromTypeProperties(activity.typeProperties, refs);
  }
  return [...refs].sort();
}

function collectPipelineRefsFromTypeProperties(
  obj: unknown,
  refs: Set<string>
): void {
  if (typeof obj !== "object" || obj === null) return;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      collectPipelineRefsFromTypeProperties(item, refs);
    }
    return;
  }
  const record = obj as Record<string, unknown>;
  if (
    record.type === "ExecutePipeline" &&
    record.typeProperties &&
    typeof record.typeProperties === "object"
  ) {
    const tp = record.typeProperties as Record<string, unknown>;
    const plRef = tp.pipeline as Record<string, unknown> | undefined;
    if (plRef && typeof plRef.referenceName === "string") {
      refs.add(plRef.referenceName);
    }
  }
  for (const value of Object.values(record)) {
    collectPipelineRefsFromTypeProperties(value, refs);
  }
}

export function validate(pipelines: Pipeline[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const pipelineNames = new Set(pipelines.map((p) => p.name));

  for (const pl of pipelines) {
    const activities = pl.properties.activities;
    const activityNames = new Set(activities.map((a) => a.name));

    // Check for missing activity dependencies
    for (const activity of activities) {
      for (const dep of activity.dependsOn) {
        if (!activityNames.has(dep.activity)) {
          issues.push({
            pipeline: pl.name,
            severity: "error",
            message: `Activity "${activity.name}" depends on "${dep.activity}" which does not exist`,
          });
        }
      }
    }

    // Check for circular dependencies
    const circularActivities = detectCircularDependencies(activities);
    if (circularActivities.length > 0) {
      issues.push({
        pipeline: pl.name,
        severity: "error",
        message: `Circular dependency detected involving: ${circularActivities.join(", ")}`,
      });
    }

    // Check for missing pipeline references
    for (const activity of activities) {
      if (activity.type === "ExecutePipeline" && activity.typeProperties) {
        const tp = activity.typeProperties as Record<string, unknown>;
        const plRef = tp.pipeline as Record<string, unknown> | undefined;
        if (plRef && typeof plRef.referenceName === "string") {
          if (!pipelineNames.has(plRef.referenceName)) {
            issues.push({
              pipeline: pl.name,
              severity: "warning",
              message: `Activity "${activity.name}" references pipeline "${plRef.referenceName}" not found in scanned directory`,
            });
          }
        }
      }
    }

    // Check for missing required parameters (no default value)
    const params = pl.properties.parameters ?? {};
    for (const [name, param] of Object.entries(params)) {
      if (param.defaultValue === undefined) {
        issues.push({
          pipeline: pl.name,
          severity: "warning",
          message: `Parameter "${name}" has no default value (type: ${param.type})`,
        });
      }
    }

    // Check for activities with no error handling
    for (const activity of activities) {
      const hasRetry = activity.policy?.retry && activity.policy.retry > 0;
      const hasErrorDep = activities.some((a) =>
        a.dependsOn.some(
          (d) =>
            d.activity === activity.name &&
            d.dependencyConditions.some(
              (c) => c === "Failed" || c === "Completed"
            )
        )
      );
      if (!hasRetry && !hasErrorDep) {
        issues.push({
          pipeline: pl.name,
          severity: "warning",
          message: `Activity "${activity.name}" (${activity.type}) has no retry policy and no failure handler`,
        });
      }
    }
  }

  return issues;
}

function detectCircularDependencies(activities: Activity[]): string[] {
  const visited = new Set<string>();
  const recursionStack = new Set<string>();
  const cycleMembers = new Set<string>();

  const activityMap = new Map<string, Activity>();
  for (const a of activities) {
    activityMap.set(a.name, a);
  }

  function dfs(name: string): boolean {
    visited.add(name);
    recursionStack.add(name);

    const activity = activityMap.get(name);
    if (activity) {
      for (const dep of activity.dependsOn) {
        if (!visited.has(dep.activity)) {
          if (dfs(dep.activity)) {
            cycleMembers.add(name);
            return true;
          }
        } else if (recursionStack.has(dep.activity)) {
          cycleMembers.add(name);
          cycleMembers.add(dep.activity);
          return true;
        }
      }
    }

    recursionStack.delete(name);
    return false;
  }

  for (const activity of activities) {
    if (!visited.has(activity.name)) {
      dfs(activity.name);
    }
  }

  return [...cycleMembers];
}
