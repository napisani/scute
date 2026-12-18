import { Effect, Predicate, Redacted, Schema } from "effect";
import {
	FetchHttpClient,
	type HttpBody,
	HttpClient,
	HttpClientError,
	HttpClientRequest,
	HttpClientResponse,
} from "effect/http";
import { getPromptConfig, Settings } from "../config";
import type { PromptName } from "../config/schema";
import { logDebug } from "./logger";

export const TokenDescriptions = Schema.Struct({
	descriptions: Schema.Array(
		Schema.Struct({ index: Schema.Int, description: Schema.String }),
	),
});

const structuredSchema = Schema.toJsonSchemaDocument(TokenDescriptions, {
	onExcessProperty: "error",
}).schema;

const decodeDescriptions = Schema.decodeUnknownEffect(
	Schema.fromJsonString(TokenDescriptions),
);

const toolName = "structured_output";

const OpenAIResponse = Schema.Struct({
	output: Schema.Array(
		Schema.Struct({
			type: Schema.String,
			content: Schema.optional(
				Schema.Array(
					Schema.Struct({
						type: Schema.String,
						text: Schema.optional(Schema.String),
					}),
				),
			),
		}),
	),
});

const AnthropicResponse = Schema.Struct({
	content: Schema.Array(
		Schema.Struct({
			type: Schema.String,
			text: Schema.optional(Schema.String),
			name: Schema.optional(Schema.String),
			input: Schema.optional(TokenDescriptions),
		}),
	),
});

const GeminiResponse = Schema.Struct({
	candidates: Schema.Array(
		Schema.Struct({
			content: Schema.optional(
				Schema.Struct({
					parts: Schema.Array(
						Schema.Struct({
							text: Schema.optional(Schema.String),
							thought: Schema.optional(Schema.Boolean),
						}),
					),
				}),
			),
		}),
	),
});

const OllamaResponse = Schema.Struct({
	message: Schema.Struct({ content: Schema.String }),
});

export class ProviderFailure extends Schema.TaggedError<ProviderFailure>()(
	"ProviderFailure",
	{
		message: Schema.String,
	},
) {}

export class ProviderResponseError extends Schema.TaggedError<ProviderResponseError>()(
	"ProviderResponseError",
	{
		message: Schema.String,
	},
) {}

const postJson = Effect.fn("provider.post")(function* <
	S extends Schema.Constraint,
>(
	request: Effect.Effect<
		HttpClientRequest.HttpClientRequest,
		HttpBody.HttpBodyError
	>,
	response: S,
) {
	const encoded = yield* request;
	const client = yield* HttpClient.HttpClient;
	const received = yield* HttpClient.withScope(client).execute(encoded);
	const success = yield* HttpClientResponse.filterStatusOk(received);

	return yield* HttpClientResponse.schemaBodyJson(response)(success);
}, Effect.scoped);

function endpoint(base: string | undefined, fallback: string, route: string) {
	return `${(base || fallback).replace(/\/+$/, "")}/${route}`;
}

function geminiText(response: typeof GeminiResponse.Type) {
	const parts = response.candidates[0]?.content?.parts ?? [];

	return parts
		.flatMap((part) => (part.thought ? [] : [part.text ?? ""]))
		.join("");
}

const providerResponse = Effect.fn("provider.response")(function* (request: {
	prompt: ReturnType<typeof getPromptConfig>;
	baseUrl: string | undefined;
	apiKey: string;
	user: string;
	system: string;
	structured: boolean;
}) {
	const { prompt, baseUrl, apiKey, user, system, structured } = request;
	const { provider, model } = prompt;
	const messages = user ? [{ role: "user", content: user }] : [];
	const temperature = structured ? undefined : prompt.temperature;
	const maxTokens = structured ? undefined : prompt.maxTokens;

	switch (provider) {
		case "openai": {
			const url = endpoint(baseUrl, "https://api.openai.com/v1", "responses");

			const response = yield* postJson(
				HttpClientRequest.bodyJson(
					HttpClientRequest.post(url).pipe(
						HttpClientRequest.bearerToken(apiKey),
					),
					{
						model,
						instructions: system,
						input: messages,
						temperature,
						max_output_tokens: maxTokens,
						text: structured
							? {
									format: {
										type: "json_schema",
										name: toolName,
										schema: structuredSchema,
										strict: true,
									},
								}
							: undefined,
					},
				),
				OpenAIResponse,
			);

			return response.output
				.flatMap((item) =>
					item.type === "message" ? (item.content ?? []) : [],
				)
				.flatMap((part) =>
					part.type === "output_text" ? [part.text ?? ""] : [],
				)
				.join("");
		}

		case "anthropic": {
			const url = endpoint(baseUrl, "https://api.anthropic.com/v1", "messages");

			const response = yield* postJson(
				HttpClientRequest.bodyJson(
					HttpClientRequest.post(url, {
						headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
					}),
					{
						model,
						messages,
						system,
						temperature,
						max_tokens: maxTokens ?? 4096,
						tools: structured
							? [
									{
										name: toolName,
										description: "Provide token descriptions",
										input_schema: structuredSchema,
									},
								]
							: undefined,
						tool_choice: structured
							? { type: "tool", name: toolName }
							: undefined,
					},
				),
				AnthropicResponse,
			);

			const tool = structured
				? response.content.find(
						(part) => part.type === "tool_use" && part.name === toolName,
					)
				: undefined;

			return (
				tool?.input ?? response.content.map((item) => item.text ?? "").join("")
			);
		}

		case "gemini": {
			const route = `models/${encodeURIComponent(model.replace(/^models\//, ""))}:generateContent`;

			const url = endpoint(
				baseUrl,
				"https://generativelanguage.googleapis.com/v1beta",
				route,
			);

			const response = yield* postJson(
				HttpClientRequest.bodyJson(
					HttpClientRequest.post(url, {
						headers: { "x-goog-api-key": apiKey },
					}),
					{
						contents: messages.map((message) => ({
							role: message.role,
							parts: [{ text: message.content }],
						})),
						systemInstruction: { parts: [{ text: system }] },
						generationConfig: {
							temperature,
							maxOutputTokens: maxTokens,
							responseMimeType: structured ? "application/json" : undefined,
							responseJsonSchema: structured ? structuredSchema : undefined,
						},
					},
				),
				GeminiResponse,
			);

			return geminiText(response);
		}

		case "ollama": {
			const url = endpoint(baseUrl, "http://localhost:11434", "api/chat");

			const response = yield* postJson(
				HttpClientRequest.bodyJson(HttpClientRequest.post(url), {
					model,
					stream: false,
					messages: [{ role: "system", content: system }, ...messages],
					format: structured ? structuredSchema : undefined,
					options: { temperature, num_predict: maxTokens },
				}),
				OllamaResponse,
			);

			return response.message.content;
		}
	}
});

const request = Effect.fn("provider.request")(function* (
	name: PromptName,
	user: string,
	system: string,
) {
	const settings = yield* Settings;
	const prompt = getPromptConfig(settings, name);

	const provider = settings.config.providers.find(
		(item) => item.name === prompt.provider,
	);

	const apiKey = provider?.apiKey ? Redacted.value(provider.apiKey) : "";

	if (prompt.provider !== "ollama" && !apiKey) {
		return yield* new ProviderFailure({
			message: `Missing ${prompt.provider} API key`,
		});
	}

	const structured = name === "describeTokens";

	const query = structured
		? user
		: (prompt.userPrompt ? `${prompt.userPrompt}\n\n${user}` : user)
				.replace(/\s+/g, " ")
				.trim();

	const instructions = (prompt.systemPromptOverride ?? system).trim();

	yield* logDebug(
		`provider: start operation=${name} provider=${prompt.provider}`,
	);

	return yield* providerResponse({
		prompt,
		baseUrl: provider?.baseUrl,
		apiKey,
		user: query,
		system: instructions,
		structured,
	}).pipe(
		Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
		Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
		Effect.mapError((error) => {
			if (
				Schema.isSchemaError(error) ||
				(HttpClientError.isHttpClientError(error) &&
					Predicate.isTagged(error.reason, "DecodeError"))
			) {
				return new ProviderResponseError({
					message: "Invalid provider response",
				});
			}

			if (
				HttpClientError.isHttpClientError(error) &&
				Predicate.isTagged(error.reason, "StatusCodeError")
			) {
				return new ProviderFailure({
					message: `${prompt.provider} returned HTTP ${error.reason.response.status}`,
				});
			}

			return new ProviderFailure({
				message: `Could not reach ${prompt.provider}`,
			});
		}),
		Effect.timeoutOrElse({
			duration: "60 seconds",
			orElse: () =>
				Effect.fail(
					new ProviderFailure({
						message: `${prompt.provider} request timed out`,
					}),
				),
		}),
		Effect.tapError((error) => logDebug(`provider: ${name}: ${error.message}`)),
	);
});

export const requestText = Effect.fn("provider.text")(function* (
	name: PromptName,
	user: string,
	system: string,
) {
	const response = yield* request(name, user, system);

	return yield* Schema.decodeUnknownEffect(Schema.String)(response).pipe(
		Effect.mapError(
			() =>
				new ProviderResponseError({
					message: "Invalid provider text response",
				}),
		),
	);
});

export const requestDescriptions = Effect.fn("provider.descriptions")(
	function* (user: string, system: string) {
		const response = yield* request("describeTokens", user, system);

		return yield* (
			Predicate.isString(response)
				? decodeDescriptions(response)
				: Schema.decodeUnknownEffect(TokenDescriptions)(response)
		).pipe(
			Effect.mapError(
				() =>
					new ProviderResponseError({
						message: "Invalid provider token descriptions",
					}),
			),
		);
	},
);
