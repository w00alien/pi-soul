/**
 * pi-soul — customize only the "role" paragraph of pi's system prompt.
 *
 * Pi's default system prompt opens with a fixed role paragraph:
 *
 *   "You are an expert coding assistant operating inside pi, a coding agent
 *    harness. You help users by reading files, executing commands, editing
 *    code, and writing new files."
 *
 * This extension replaces ONLY that opening paragraph with the contents of a
 * user-editable template (`soul.md`), and leaves everything pi's own code
 * builds after it — the Available tools list, Guidelines, pi documentation
 * paths, project context, and skills — completely untouched.
 *
 * It works by hooking `before_agent_start`, taking the fully-assembled prompt
 * string pi hands us, and swapping out the text that precedes the
 * "Available tools:" section. The rest of the string is preserved verbatim.
 *
 * Template lookup (first match wins, re-read every turn so edits are live):
 *   1. <cwd>/.pi/soul.md      — project-local, only when the project is trusted
 *   2. <agentDir>/soul.md     — global (~/.pi/agent/soul.md by default)
 * If neither exists, the extension is a no-op and pi's default role is kept.
 *
 * Template variables (mustache-style {{name}}), all sourced from the same data
 * pi used to build the prompt:
 *   {{readmePath}} {{docsPath}} {{examplesPath}}  — pi documentation locations
 *   {{cwd}}                                       — working directory
 *   {{date}}                                      — current date (YYYY-MM-DD)
 *   {{tools}}                                     — comma-separated active tools
 *   {{guidelines}}                                — active guideline bullets
 * Unknown variables are left untouched.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	type BuildSystemPromptOptions,
	CONFIG_DIR_NAME,
	type ExtensionAPI,
	getAgentDir,
	getDocsPath,
	getExamplesPath,
	getReadmePath,
} from "@earendil-works/pi-coding-agent";

/** The default prompt places the role paragraph immediately before this marker. */
const MARKER = "\n\nAvailable tools:";

const TEMPLATE_FILENAME = "soul.md";

interface TemplateHit {
	path: string;
	content: string;
}

/**
 * Locate and read the active soul template.
 * Project-local template is only honored when the project is trusted.
 * Returns undefined when no template exists (extension stays a no-op).
 * Read errors are swallowed so a broken file never breaks an agent turn.
 */
function loadTemplate(cwd: string, projectTrusted: boolean): TemplateHit | undefined {
	const candidates: string[] = [];
	if (projectTrusted) {
		candidates.push(join(cwd, CONFIG_DIR_NAME, TEMPLATE_FILENAME));
	}
	candidates.push(join(getAgentDir(), TEMPLATE_FILENAME));

	for (const path of candidates) {
		try {
			if (!existsSync(path)) {
				continue;
			}
			const content = readFileSync(path, "utf8");
			if (content.trim().length === 0) {
				continue;
			}
			return { path, content };
		} catch {
			// Unreadable candidate — skip it and try the next.
		}
	}
	return undefined;
}

/** Today's date as YYYY-MM-DD, matching pi's own formatting. */
function today(): string {
	const now = new Date();
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/** Build the {{name}} -> value map from the same options pi used. */
function buildVariables(options: BuildSystemPromptOptions): Record<string, string> {
	const tools = options.selectedTools ?? ["read", "bash", "edit", "write"];
	const guidelines = (options.promptGuidelines ?? [])
		.map((g) => g.trim())
		.filter((g) => g.length > 0)
		.map((g) => `- ${g}`)
		.join("\n");

	return {
		readmePath: getReadmePath(),
		docsPath: getDocsPath(),
		examplesPath: getExamplesPath(),
		cwd: options.cwd.replace(/\\/g, "/"),
		date: today(),
		tools: tools.join(", "),
		guidelines,
	};
}

/** Substitute {{name}} tokens. Unknown names are left as-is. */
function renderTemplate(template: string, variables: Record<string, string>): string {
	return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, name: string) => {
		return name in variables ? variables[name] : match;
	});
}

/** Render the role paragraph from a template, or undefined if nothing usable. */
function renderRole(template: string, options: BuildSystemPromptOptions): string | undefined {
	const role = renderTemplate(template, buildVariables(options)).trim();
	return role.length > 0 ? role : undefined;
}

export default function piSoul(pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const { systemPrompt, systemPromptOptions } = event;

		// If the user already replaced the whole prompt (SYSTEM.md / --system-prompt),
		// the default role paragraph isn't present — leave their prompt alone.
		if (systemPromptOptions.customPrompt) {
			return;
		}

		// The role paragraph is everything before the Available tools section.
		const idx = systemPrompt.indexOf(MARKER);
		if (idx === -1) {
			return; // Unexpected prompt shape — don't risk corrupting it.
		}

		const hit = loadTemplate(systemPromptOptions.cwd, ctx.isProjectTrusted());
		if (!hit) {
			return; // No template — keep pi's default role.
		}

		let role: string | undefined;
		try {
			role = renderRole(hit.content, systemPromptOptions);
		} catch {
			return; // Rendering failed — keep the default rather than break the turn.
		}
		if (!role) {
			return;
		}

		// Swap the role prefix, preserve the rest of pi's prompt verbatim.
		return { systemPrompt: role + systemPrompt.slice(idx) };
	});

	pi.registerCommand("soul", {
		description: "Show the active soul template and the role it produces",
		handler: async (_args, ctx) => {
			const options = ctx.getSystemPromptOptions();

			if (options.customPrompt) {
				ctx.ui.notify(
					"A full custom prompt is active (SYSTEM.md or --system-prompt); pi-soul is inactive this session.",
					"info",
				);
				return;
			}

			const hit = loadTemplate(options.cwd, ctx.isProjectTrusted());
			if (!hit) {
				const searched = [
					ctx.isProjectTrusted() ? join(options.cwd, CONFIG_DIR_NAME, TEMPLATE_FILENAME) : null,
					join(getAgentDir(), TEMPLATE_FILENAME),
				].filter((p): p is string => p !== null);
				ctx.ui.notify(
					`No soul.md found — using pi's default role. Searched:\n${searched.join("\n")}`,
					"info",
				);
				return;
			}

			const role = renderRole(hit.content, options) ?? "(template rendered empty — default role kept)";
			const lines = [`Template: ${hit.path}`, "", "Rendered role:", "", ...role.split("\n")];
			await ctx.ui.select("pi-soul", lines);
		},
	});
}
