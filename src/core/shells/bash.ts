import type { ShellKeybindingAction } from "../../config/schema";
import { ShellKeybindingActions } from "../../config/schema";
import {
	parseKeybinding,
	type ShellKeybindings,
	toReadlineSequence,
} from "./keybindings";

const BASH_HELPERS = `
# --- scute integration ---

if [ -z "\${SCUTE_BIN:-}" ]; then
    if command -v scute >/dev/null 2>&1; then
        SCUTE_BIN="$(command -v scute)"
    else
        SCUTE_BIN="scute"
    fi
fi

_scute_build() {
    local tmpdir
    tmpdir=$(mktemp -d "\${TMPDIR:-/tmp}/scute-output.XXXXXX") || return
    local tmpfile="$tmpdir/command"
    SCUTE_SHELL=bash SCUTE_OUTPUT_FILE="$tmpfile" "$SCUTE_BIN" build -- "$READLINE_LINE"
    if [ -f "$tmpfile" ]; then
        READLINE_LINE=$(< "$tmpfile")
        READLINE_POINT=\${#READLINE_LINE}
        rm -f "$tmpfile"
    fi
    rmdir "$tmpdir"
}

# --- end scute integration ---
`;

const BASH_ACTION_FUNCTIONS = {
	build: "_scute_build",
} satisfies Record<ShellKeybindingAction, string>;

function renderBashKeybindings(bindings: ShellKeybindings): string {
	const lines: string[] = [];
	const usedSequences = new Map<string, ShellKeybindingAction>();

	for (const action of ShellKeybindingActions) {
		const shortcuts = bindings[action];

		if (!shortcuts.length) {
			continue;
		}

		const handler = BASH_ACTION_FUNCTIONS[action];

		for (const shortcut of shortcuts) {
			const parsed = parseKeybinding(shortcut);

			if (!parsed) {
				continue;
			}

			const sequence = toReadlineSequence(parsed);

			if (!sequence) {
				continue;
			}

			const existingAction = usedSequences.get(sequence);

			if (existingAction) {
				continue;
			}

			usedSequences.set(sequence, action);
			lines.push(`bind -x '"${sequence}": ${handler}'`);
		}
	}

	if (!lines.length) {
		return "";
	}

	const indentedLines = lines.map((line) => `    ${line}`).join("\n");

	return `\n# Keybindings\nif [[ $- == *i* ]] && [[ -t 0 ]] && bind -v >/dev/null 2>&1; then\n${indentedLines}\nfi\n`;
}

export function getBashInitScript(bindings: ShellKeybindings): string {
	return `${BASH_HELPERS}${renderBashKeybindings(bindings)}`;
}
