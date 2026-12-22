import { alignDescriptions } from "../src/core/token-alignment.ts";

type Index = -1 | 0 | 1 | 2;

let first: Index = 0;
let second: Index = 0;

export function receive(a: Index, b: Index) {
	first = a;
	second = b;
}

export function everyRequestedIndexHasAnAnswerOrIsMissing(): boolean {
	const result = alignDescriptions([{ index: first, description: " first " }, {
		index: second,
		description: "second",
	}], 2);

	return [0, 1].every((i) => {
		const secondValue = i === second ? "second" : "";
		const expected = i === first ? "first" : secondValue;

		return result.descriptions[i] === expected &&
			result.missingIndices.includes(i) === (expected === "");
	});
}

export function rejectsSpuriousAndDuplicateIndices(): boolean {
	const result = alignDescriptions([{ index: first, description: "first" }, {
		index: second,
		description: "second",
	}], 2);

	return result.extraIndices.length ===
			Number(first < 0 || first > 1) + Number(second < 0 || second > 1) &&
		result.duplicateIndices.length ===
			Number(first === second && (first === 0 || first === 1));
}
