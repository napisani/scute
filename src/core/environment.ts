import { Schema } from "effect";

const Text = Schema.optional(Schema.String);
const Secret = Schema.optional(Schema.RedactedFromValue(Schema.String));

export const Environment = Schema.Struct({
	OPENAI_API_KEY: Secret,
	ANTHROPIC_API_KEY: Secret,
	GEMINI_API_KEY: Secret,
	GOOGLE_API_KEY: Secret,
	OLLAMA_BASE_URL: Text,
	SCUTE_DEBUG: Text,
	SCUTE_SHELL: Text,
	SCUTE_OUTPUT_FILE: Text,
	SHELL: Text,
	READLINE_LINE: Text,
	SCUTE_DEFAULT_MODEL: Text,
	SCUTE_DEFAULT_PROVIDER: Text,
	HISTFILE: Text,
	HOME: Text,
});

export type Environment = typeof Environment.Type;
