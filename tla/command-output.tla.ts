import { sanitizeCommandOutput } from "../src/core/command-output.ts";

type Decoration = "none" | "sgr" | "csi-tilde" | "osc-bell" | "osc-st";

type Envelope = "raw" | "prompt" | "fenced" | "label";

let decoration: Decoration = "none";
let envelope: Envelope = "raw";

export function emit(control: Decoration, wrapper: Envelope) {
	decoration = control;
	envelope = wrapper;
}

const controls: Record<Decoration, string> = {
	none: "",
	sgr: "\u001b[32m",
	"csi-tilde": "\u001b[1~",
	"osc-bell": "\u001b]0;Example\u0007",
	"osc-st": "\u001b]0;Example\u001b\\",
};

export function completeControlSequencesPreserveTheCommand(): boolean {
	const plain = "echo sample";

	const wrappers: Record<Envelope, string> = {
		raw: plain,
		prompt: `$ ${plain}`,
		fenced: `\`\`\`sh\n${plain}\n\`\`\``,
		label: `Command: ${plain}`,
	};

	return sanitizeCommandOutput(controls[decoration] + wrappers[envelope]) ===
		plain;
}
