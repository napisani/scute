import { normalizeKeyId } from "../src/utils/keyboard.ts";

type Input = "enter" | "return" | "space" | "letter";

type Sequence = "" | "\r" | "\n" | " " | "x";

let key: Input = "enter";
let sequence: Sequence = "";
let shift = false;

export function press(input: Input, bytes: Sequence, shifted: boolean) {
	key = input;
	sequence = bytes;
	shift = shifted;
}

export function controlAliasesAreCanonical(): boolean {
	const id = normalizeKeyId({ name: key, sequence, shift });

	if (sequence === "\r" || sequence === "\n") {
		return id === "return";
	}

	if (sequence === " ") {
		return id === "space";
	}

	return sequence === "" || id === sequence;
}

export function missingSequenceFallsBackToKey(): boolean {
	if (sequence !== "") {
		return true;
	}

	if (key === "letter") {
		return normalizeKeyId({ name: "a", shift }) === (shift ? "A" : "a");
	}

	return normalizeKeyId({ name: key, shift }) ===
		(key === "enter" ? "return" : key);
}
