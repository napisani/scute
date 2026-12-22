import {
	firstNonblank,
	mergeProviders,
} from "../src/config/provider-overrides.ts";

type Key = "" | "  " | "key" | undefined;

let google: Key = undefined;
let gemini: Key = undefined;

export function environment(googleKey: Key, geminiKey: Key) {
	google = googleKey;
	gemini = geminiKey;
}

export function FirstNonblankWinsAndTheRestOfTheConfigSurvives(): boolean {
	const selected = firstNonblank(
		(key: string) => key,
		google === "key" ? "google" : google,
		gemini,
	);

	const [provider, other] = mergeProviders(
		[{ name: "gemini", apiKey: "configured", baseUrl: "fixture" }, {
			name: "openai",
			apiKey: "other",
		}],
		selected === undefined ? [] : [{ name: "gemini", apiKey: selected }],
	);

	const fallback = gemini === "key" ? "key" : "configured";
	const expected = google === "key" ? "google" : fallback;

	return provider?.apiKey === expected && provider.baseUrl === "fixture" &&
		other?.apiKey === "other";
}
