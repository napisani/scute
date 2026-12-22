import { buildContextWithBm25 } from "../src/core/manpage/retrieval-bm25.ts";

type Budget = 0 | 1 | 8 | 40 | 120;

let budget: Budget = 120;
let sections = true;

export function retrieve(cap: Budget, required: boolean) {
	budget = cap;
	sections = required;
}

export function neverExceedsTheCharacterBudget(): boolean {
	const context = buildContextWithBm25(
		{
			command: "example",
			fullText: "Example formats data.\n\nA second paragraph explains a flag.",
			name: sections ? "example - formats data" : undefined,
			synopsis: sections ? "example [--flag]" : undefined,
		},
		[{ value: "--flag", type: "option" }],
		{ maxChars: budget },
	);

	return context.length <= budget &&
		(budget < 40 || context.startsWith("Man page context for `example`:"));
}
