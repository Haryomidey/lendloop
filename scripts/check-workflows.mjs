/** Guard the exported workflows: no secrets or captured data, and errors are always reported. */
import { readdirSync, readFileSync } from "node:fs";

const DIR = "n8n/workflows";
const ERROR_HANDLER = "lendloopErrors01";
const problems = [];
const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
const workflows = files.map((file) => ({ file, text: readFileSync(`${DIR}/${file}`, "utf8") })).map((w) => ({ ...w, data: JSON.parse(w.text) }));
const ids = new Set(workflows.map((w) => w.data.id));

for (const { file, text, data } of workflows) {
  const report = (message) => problems.push(`${file}: ${message}`);
  if (Object.keys(data.pinData ?? {}).length) report("contains pinned data from a real run");
  if (data.staticData) report("contains static data");
  if (/\b[0-9a-f]{40,}\b|\bsk_(?:test|live)_|\bBearer\s+[\w-]{16,}/i.test(text)) report("contains something that looks like a secret");
  // An error in a sub-workflow surfaces in its caller. Reporting it from both would count it twice, and the
  // error handler calls a sub-workflow itself, so a report about that one could trigger the next without end.
  const isEntryPoint = data.id !== ERROR_HANDLER && !data.nodes.some((n) => n.type.endsWith(".executeWorkflowTrigger"));
  if (isEntryPoint && data.settings?.errorWorkflow !== ERROR_HANDLER) report("has no error workflow");
  if (!isEntryPoint && data.settings?.errorWorkflow) report("must not have an error workflow");
  const names = new Set(data.nodes.map((n) => n.name));
  for (const node of data.nodes) {
    for (const [type, ref] of Object.entries(node.credentials ?? {})) if (Object.keys(ref).some((k) => k !== "id" && k !== "name")) report(`"${node.name}" embeds ${type} credential data`);
    if (typeof node.parameters.sendBody === "string") report(`"${node.name}" sets sendBody with an expression, which n8n ignores`);
    const target = node.type.endsWith(".executeWorkflow") && node.parameters.workflowId.value;
    if (target && !ids.has(target)) report(`"${node.name}" calls a workflow that is not in the repository`);
  }
  for (const [from, outputs] of Object.entries(data.connections)) for (const link of outputs.main.flat()) if (!names.has(from) || !names.has(link.node)) report(`broken connection from "${from}" to "${link.node}"`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${files.length} workflows checked.`);
