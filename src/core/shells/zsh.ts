import type { ShellKeybindingAction } from "../../config/schema";
import { ShellKeybindingActions } from "../../config/schema";
import {
	parseKeybinding,
	type ShellKeybindings,
	toZshSequence,
} from "./keybindings";

const ZSH_HELPERS = `
# --- scute integration ---

if [ -z "\${SCUTE_BIN:-}" ]; then
    if command -v scute >/dev/null 2>&1; then
        SCUTE_BIN="$(command -v scute)"
    else
        SCUTE_BIN="scute"
    fi
fi

# ZLE replaces stdin while a widget runs; Bun needs the original PTY.
if [[ -t 0 ]] && [[ -z \${_SCUTE_TTY_FD:-} ]]; then
    exec {_SCUTE_TTY_FD}<&0
fi

_scute_build() {
    [[ -n \${_SCUTE_TTY_FD:-} ]] || return
    local tmpdir
    tmpdir=$(mktemp -d "\${TMPDIR:-/tmp}/scute-output.XXXXXX") || return
    local tmpfile="$tmpdir/command"
    SCUTE_SHELL=zsh SCUTE_OUTPUT_FILE="$tmpfile" "$SCUTE_BIN" build -- "$BUFFER" <&$_SCUTE_TTY_FD
    if [ -f "$tmpfile" ]; then
        BUFFER=$(<"$tmpfile")
        CURSOR=\${#BUFFER}
        rm -f "$tmpfile"
    fi
    rmdir "$tmpdir"
    zle redisplay
}

zle -N scute-build _scute_build

# --- end scute integration ---
`;

const ZSH_ACTION_WIDGETS = {
	build: "scute-build",
} satisfies Record<ShellKeybindingAction, string>;

function renderZshKeybindings(bindings: ShellKeybindings): string {
	const lines: string[] = [];
	const usedSequences = new Map<string, ShellKeybindingAction>();

	for (const action of ShellKeybindingActions) {
		const shortcuts = bindings[action];

		if (!shortcuts.length) {
			continue;
		}

		const widget = ZSH_ACTION_WIDGETS[action];

		for (const shortcut of shortcuts) {
			const parsed = parseKeybinding(shortcut);

			if (!parsed) {
				continue;
			}

			const sequence = toZshSequence(parsed);

			if (!sequence) {
				continue;
			}

			const existingAction = usedSequences.get(sequence);

			if (existingAction) {
				continue;
			}

			usedSequences.set(sequence, action);
			lines.push(`bindkey '${sequence}' ${widget}`);
		}
	}

	if (!lines.length) {
		return "";
	}

	return `\n# Keybindings\n${lines.join("\n")}\n`;
}

export function getZshInitScript(bindings: ShellKeybindings): string {
	return `${ZSH_HELPERS}${renderZshKeybindings(bindings)}`;
}
