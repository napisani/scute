import { expect, it } from "bun:test";
import { Deferred, Effect, Fiber, Schema } from "effect";
import { requestDescriptions, requestText } from "../../src/core/provider";
import { serveFixture } from "../utils/http-fixture";
import { testLayer, testSettings } from "../utils/settings";

const FixtureBody = Schema.fromJsonString(
	Schema.Struct({
		model: Schema.optional(Schema.String),
		instructions: Schema.optional(Schema.String),
		input: Schema.optional(Schema.Json),
		system: Schema.optional(Schema.String),
		messages: Schema.optional(Schema.Json),
		systemInstruction: Schema.optional(Schema.Json),
		contents: Schema.optional(Schema.Json),
		temperature: Schema.optional(Schema.Number),
		max_output_tokens: Schema.optional(Schema.Number),
		max_tokens: Schema.optional(Schema.Number),
		options: Schema.optional(
			Schema.Struct({
				temperature: Schema.optional(Schema.Number),
				num_predict: Schema.optional(Schema.Number),
			}),
		),
		format: Schema.optional(Schema.Json),
		text: Schema.optional(Schema.Json),
		tools: Schema.optional(Schema.Json),
		tool_choice: Schema.optional(Schema.Json),
		stream: Schema.optional(Schema.Boolean),
		generationConfig: Schema.optional(
			Schema.Struct({
				responseJsonSchema: Schema.optional(Schema.Json),
				responseMimeType: Schema.optional(Schema.String),
				temperature: Schema.optional(Schema.Number),
				maxOutputTokens: Schema.optional(Schema.Number),
			}),
		),
	}),
);

const descriptions = {
	descriptions: [{ index: 0, description: "Fixture token" }],
};

const serialized = JSON.stringify(descriptions);

const fixtures = [
	{
		name: "openai",
		fields: (content: string, temperature?: number, maxTokens?: number) => ({
			model: "fixture",
			instructions: "fixture system",
			input: [{ role: "user", content }],
			temperature,
			max_output_tokens: maxTokens,
		}),
		path: "/responses",
		key: "authorization",
		value: "Bearer fixture-key",
		structured: (body: typeof FixtureBody.Type) => body.text,
		generation: (body: typeof FixtureBody.Type) => [
			body.temperature,
			body.max_output_tokens,
		],
		reply: (structured: boolean) => ({
			output: [
				{
					type: "message",
					content: [
						{
							type: "output_text",
							text: structured ? serialized : "Fixture text",
						},
					],
				},
			],
		}),
	},
	{
		name: "anthropic",
		fields: (content: string, temperature?: number, maxTokens?: number) => ({
			model: "fixture",
			system: "fixture system",
			messages: [{ role: "user", content }],
			temperature,
			max_tokens: maxTokens ?? 4096,
		}),
		path: "/messages",
		key: "x-api-key",
		value: "fixture-key",
		structured: (body: typeof FixtureBody.Type) => body.tools,
		generation: (body: typeof FixtureBody.Type) => [
			body.temperature,
			body.max_tokens,
		],
		reply: (structured: boolean) => ({
			content: structured
				? [{ type: "tool_use", name: "structured_output", input: descriptions }]
				: [{ type: "text", text: "Fixture text" }],
		}),
	},
	{
		name: "gemini",
		fields: (content: string, temperature?: number, maxTokens?: number) => ({
			systemInstruction: { parts: [{ text: "fixture system" }] },
			contents: [{ role: "user", parts: [{ text: content }] }],
			generationConfig: { temperature, maxOutputTokens: maxTokens },
		}),
		path: "/models/fixture:generateContent",
		key: "x-goog-api-key",
		value: "fixture-key",
		structured: (body: typeof FixtureBody.Type) =>
			body.generationConfig?.responseJsonSchema,
		generation: (body: typeof FixtureBody.Type) => [
			body.generationConfig?.temperature,
			body.generationConfig?.maxOutputTokens,
		],
		reply: (structured: boolean) => ({
			candidates: [
				{
					content: {
						parts: [
							{ thought: true, text: "Not output" },
							{ text: structured ? serialized : "Fixture text" },
						],
					},
				},
			],
		}),
	},
	{
		name: "ollama",
		fields: (content: string, temperature?: number, maxTokens?: number) => ({
			model: "fixture",
			messages: [
				{ role: "system", content: "fixture system" },
				{ role: "user", content },
			],
			options: { temperature, num_predict: maxTokens },
		}),
		path: "/api/chat",
		key: "authorization",
		value: null,
		structured: (body: typeof FixtureBody.Type) => body.format,
		generation: (body: typeof FixtureBody.Type) => [
			body.options?.temperature,
			body.options?.num_predict,
		],
		reply: (structured: boolean) => ({
			message: { content: structured ? serialized : "Fixture text" },
		}),
	},
] as const;

for (const fixture of fixtures) {
	it(`${fixture.name} sends authenticated text and structured requests to its selected endpoint`, () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const requests: boolean[] = [];

				const server = yield* serveFixture((request) =>
					Effect.gen(function* () {
						const contents = yield* Effect.tryPromise(() => request.text());

						const body =
							yield* Schema.decodeUnknownEffect(FixtureBody)(contents);

						const schema = fixture.structured(body);
						const structured = Boolean(schema);

						expect(request.method).toBe("POST");
						expect(new URL(request.url).pathname).toBe(fixture.path);
						expect(request.headers.get(fixture.key)).toBe(fixture.value);
						expect(request.headers.has("traceparent")).toBe(false);

						const structuredLimit =
							fixture.name === "anthropic" ? 4096 : undefined;

						expect(fixture.generation(body)).toEqual(
							structured ? [undefined, structuredLimit] : [0.4, 150],
						);

						const fields = structured
							? fixture.fields("fixture JSON")
							: fixture.fields("fixture prompt", 0.4, 150);

						expect(body).toMatchObject(
							Schema.decodeUnknownSync(FixtureBody)(JSON.stringify(fields)),
						);

						if (fixture.name === "ollama") {
							expect(body.stream).toBe(false);
						}

						if (structured && fixture.name === "anthropic") {
							expect(body.tool_choice).toEqual({
								type: "tool",
								name: "structured_output",
							});
						}

						if (structured && fixture.name === "gemini") {
							expect(body.generationConfig?.responseMimeType).toBe(
								"application/json",
							);
						}

						if (structured) {
							expect(JSON.stringify(schema)).toContain(
								'"required":["descriptions"]',
							);
						}

						requests.push(structured);

						return Response.json(fixture.reply(structured));
					}),
				);

				const settings = testSettings({
					providers: [
						{
							name: fixture.name,
							apiKey: "fixture-key",
							baseUrl: server.url.origin,
						},
					],
					promptDefaults: {
						provider: fixture.name,
						model: "fixture",
						temperature: 0.4,
						maxTokens: 150,
					},
				});

				const layer = testLayer(settings);

				expect(
					yield* requestText(
						"generate",
						"fixture prompt",
						"fixture system",
					).pipe(Effect.provide(layer)),
				).toBe("Fixture text");
				expect(
					yield* requestDescriptions("fixture JSON", "fixture system").pipe(
						Effect.provide(layer),
					),
				).toEqual(descriptions);
				expect(requests).toEqual([false, true]);
			}).pipe(Effect.scoped),
		));
}

it("interrupts an in-flight request and does not retry it", () =>
	Effect.runPromise(
		Effect.gen(function* () {
			const seen = yield* Deferred.make<void>();
			const aborted = yield* Deferred.make<void>();
			let requests = 0;

			const server = yield* serveFixture((request) =>
				Effect.gen(function* () {
					requests += 1;
					yield* Effect.tryPromise(() => request.text());
					yield* Deferred.succeed(seen, undefined);

					return yield* Effect.never;
				}).pipe(Effect.onInterrupt(() => Deferred.succeed(aborted, undefined))),
			);

			const settings = testSettings(
				{ promptDefaults: { provider: "ollama" } },
				{ OLLAMA_BASE_URL: server.url.origin },
			);

			const work = requestText("generate", "fixture", "fixture").pipe(
				Effect.provide(testLayer(settings)),
			);

			const fiber = yield* Effect.forkScoped(work);

			yield* Deferred.await(seen);
			yield* Fiber.interrupt(fiber);
			yield* Deferred.await(aborted);

			expect(requests).toBe(1);
		}).pipe(Effect.scoped, Effect.timeout("5 seconds")),
	));

it("reports invalid JSON separately from an unreachable provider", () =>
	Effect.runPromise(
		Effect.gen(function* () {
			const server = yield* serveFixture(() =>
				Effect.succeed(new Response("fixture private data")),
			);

			const settings = testSettings(
				{ promptDefaults: { provider: "ollama" } },
				{ OLLAMA_BASE_URL: server.url.origin },
			);

			const failure = yield* requestText("generate", "fixture", "fixture").pipe(
				Effect.provide(testLayer(settings)),
				Effect.flip,
			);

			expect(failure.message).toBe("Invalid provider response");
		}).pipe(Effect.scoped),
	));
