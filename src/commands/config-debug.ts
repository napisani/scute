import { Effect } from "effect";
import { Settings } from "../config";
import { emitOutput } from "../core/output";

function redactPrompt<
	T extends {
		userPrompt?: string | undefined;
		systemPromptOverride?: string | undefined;
	},
>(prompt: T) {
	return {
		...prompt,
		userPrompt: prompt.userPrompt ? "[CONFIGURED]" : undefined,
		systemPromptOverride: prompt.systemPromptOverride
			? "[CONFIGURED]"
			: undefined,
	};
}

export const configDebug = Effect.fn("configDebug")(function* () {
	const { config, environment } = yield* Settings;

	const payload = {
		config: {
			...config,
			clipboardCommand: config.clipboardCommand ? "[CONFIGURED]" : undefined,
			historyCommand: config.historyCommand ? "[CONFIGURED]" : undefined,
			promptDefaults: redactPrompt(config.promptDefaults),
			prompts: Object.fromEntries(
				Object.entries(config.prompts).map(([name, prompt]) => [
					name,
					redactPrompt(prompt),
				]),
			),
			providers: config.providers.map((provider) => ({
				name: provider.name,
				apiKey: provider.apiKey ? "[REDACTED]" : undefined,
				baseUrl: provider.baseUrl ? "[CONFIGURED]" : undefined,
			})),
		},
		environment: {
			...environment,
			OPENAI_API_KEY: environment.OPENAI_API_KEY ? "[REDACTED]" : undefined,
			ANTHROPIC_API_KEY: environment.ANTHROPIC_API_KEY
				? "[REDACTED]"
				: undefined,
			GEMINI_API_KEY: environment.GEMINI_API_KEY ? "[REDACTED]" : undefined,
			GOOGLE_API_KEY: environment.GOOGLE_API_KEY ? "[REDACTED]" : undefined,
			OLLAMA_BASE_URL: environment.OLLAMA_BASE_URL ? "[CONFIGURED]" : undefined,
			READLINE_LINE: environment.READLINE_LINE ? "[REDACTED]" : undefined,
		},
	};

	yield* emitOutput(JSON.stringify(payload, null, 2));
});
