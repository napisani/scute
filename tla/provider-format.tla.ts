import { endpoint, geminiText } from "../src/core/provider-format.ts";

type Base = "" | "https://example.invalid/v1" | "https://example.invalid/v1///";

let base: Base = "";
let withThought = false;

export function configure(url: Base, thought: boolean) {
	base = url;
	withThought = thought;
}

export function TheRouteIsAppendedOnceAndThoughtPartsAreNeverVisible(): boolean {
	const parts = [
		{ text: "first" },
		{ text: "internal", thought: withThought },
		{ text: "last" },
	];

	const text = geminiText({
		candidates: [{ content: { parts } }, {
			content: { parts: [{ text: "alternative" }] },
		}],
	});

	return endpoint(base, "https://example.invalid/v1/", "messages") ===
			"https://example.invalid/v1/messages" &&
		text === (withThought ? "firstlast" : "firstinternallast");
}
