import { calculateTokenPositions } from "../src/utils/tokenPositions.ts";

type Token = "x" | "--flag" | "🚀";

let first: Token = "x";
let second: Token = "--flag";
let described = false;

export function render(a: Token, b: Token, withDescription: boolean) {
	first = a;
	second = b;
	described = withDescription;
}

function positions() {
	return calculateTokenPositions(
		[{ type: "command", value: first }, { type: "argument", value: second }],
		described ? ["first"] : [],
	);
}

export function offsetsSliceTheDisplayedText(): boolean {
	const text = `${first} ${second}`;

	return positions().map(({ start, end }) => text.slice(start, end)).join(
		"|",
	) ===
		`${first}|${second}`;
}

export function missingDescriptionDoesNotAffectIndex(): boolean {
	return positions().map(({ index, description }) => `${index}:${description}`)
		.join("|") ===
		(described ? "0:first|1:" : "0:|1:");
}
