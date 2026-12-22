export function endpoint(
	base: string | undefined,
	fallback: string,
	route: string,
) {
	return `${(base || fallback).replace(/\/+$/, "")}/${route}`;
}

export function geminiText(
	response: {
		candidates: readonly {
			content?: { parts: readonly { text?: string; thought?: boolean }[] };
		}[];
	},
) {
	const parts = response.candidates[0]?.content?.parts ?? [];

	return parts
		.flatMap((part) => (part.thought ? [] : [part.text ?? ""]))
		.join("");
}
