import {
	toReadlineSequence,
	toZshSequence,
} from "../src/core/shells/keybindings.ts";

type Key = "a" | "space" | '"' | "'" | "\\" | "\u001b";

let key: Key = "a";
let ctrl = false;
let alt = false;
let shift = false;

export function bind(
	next: Key,
	control: boolean,
	meta: boolean,
	shifted: boolean,
) {
	key = next;
	ctrl = control;
	alt = meta;
	shift = shifted;
}

export function dangerousLiteralCharactersNeverBecomeKeys(): boolean {
	const binding = { key, modifiers: { ctrl, alt, meta: false, shift } };
	const readline = toReadlineSequence(binding);
	const zsh = toZshSequence(binding);

	if (key !== "a" && key !== "space") {
		return readline === null && zsh === null;
	}

	const alpha = shift ? "A" : "a";
	const letter = key === "a" ? alpha : " ";
	const input = ctrl ? "\\C-" + (key === "space" ? "@" : letter) : letter;
	const widget = ctrl ? "^" + (key === "space" ? "@" : "A") : letter;

	return readline === (alt ? "\\M-" : "") + input &&
		zsh === (alt ? "^[" : "") + widget;
}
