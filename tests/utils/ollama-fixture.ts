import { Effect, Schema } from "effect";
import { serveFixture } from "./http-fixture";

const ChatBody = Schema.Struct({
	model: Schema.String,
	stream: Schema.Literal(false),
	messages: Schema.Array(
		Schema.Struct({ role: Schema.String, content: Schema.String }),
	),
	format: Schema.optional(
		Schema.Struct({
			type: Schema.String,
			required: Schema.Array(Schema.String),
		}),
	),
});

type Chat = typeof ChatBody.Type;

export function serveOllama(
	respond: (chat: Chat) => Effect.Effect<string, Response>,
) {
	return serveFixture((request) =>
		Effect.gen(function* () {
			if (
				new URL(request.url).pathname !== "/api/chat" ||
				request.method !== "POST"
			) {
				return new Response(null, { status: 404 });
			}

			const raw = yield* Effect.tryPromise(() => request.text());

			const chat = yield* Schema.decodeUnknownEffect(
				Schema.fromJsonString(ChatBody),
			)(raw);

			const text = yield* respond(chat);

			return Response.json({
				model: chat.model,
				message: { role: "assistant", content: text },
				done: true,
			});
		}).pipe(
			Effect.catch((error) =>
				Effect.succeed(
					error instanceof Response
						? error
						: new Response("Invalid Ollama fixture request", { status: 400 }),
				),
			),
		),
	);
}

const UserTokens = Schema.fromJsonString(
	Schema.Struct({
		parsedTokens: Schema.Array(
			Schema.Struct({ index: Schema.Int, value: Schema.String }),
		),
	}),
);

const ExplainInput = Schema.fromJsonString(
	Schema.Struct({ command: Schema.String }),
);

const SuggestInput = Schema.fromJsonString(
	Schema.Struct({ input: Schema.String }),
);

export const fixtureResponse = Effect.fnUntraced(function* (chat: Chat) {
	const content =
		chat.messages.find((message) => message.role === "user")?.content ?? "";

	if (chat.format) {
		if (
			chat.format.type !== "object" ||
			!chat.format.required.includes("descriptions")
		) {
			return yield* Effect.fail(
				new Response("Missing descriptions schema", { status: 400 }),
			);
		}

		const { parsedTokens } = yield* Schema.decodeUnknownEffect(UserTokens)(
			content,
		).pipe(
			Effect.mapError(
				() => new Response("Missing description tokens", { status: 400 }),
			),
		);

		return JSON.stringify({
			descriptions: parsedTokens.map(({ index, value }) => ({
				index,
				description: `Token ${value}`,
			})),
		});
	}

	const explanation =
		Schema.decodeUnknownOption(ExplainInput)(content).valueOrUndefined;

	if (explanation) {
		const command = explanation.command.split(/\s+/)[0];
		yield* Effect.sleep("300 millis");

		return `${command} processes the given files and options.`;
	}

	const suggestion =
		Schema.decodeUnknownOption(SuggestInput)(content).valueOrUndefined;

	if (suggestion) {
		const prefix = (suggestion.input.split("#")[0] ?? "").trimEnd();

		return prefix === "git sta"
			? "git status --short"
			: `${prefix}${prefix.endsWith("-") ? "la" : " --line-number"}`;
	}

	return "printf '%s\\n' generated";
});
