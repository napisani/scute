import { Cause, Effect, type Layer, Schedule, Schema, Stream } from "effect";
import { AsyncResult, Atom, type Reactivity } from "effect/reactivity";
import { fetchShellHistory } from "../core/history";
import { explain, generateCommand, suggest } from "../core/llm";
import { logTrace, type TracePayload } from "../core/logger";
import { ProviderFailure, ProviderResponseError } from "../core/provider";
import { buildParsedCommand } from "../core/shells";
import type { ParsedCommand } from "../core/shells/common";
import { describeTokens } from "../core/token-descriptions";

export type EditorServices = Exclude<
	Effect.Services<
		ReturnType<
			typeof explain | typeof describeTokens | typeof fetchShellHistory
		>
	>,
	Reactivity.Reactivity
>;

class EmptyResponse extends Schema.TaggedError<EmptyResponse>()(
	"EmptyResponse",
	{
		message: Schema.String,
	},
) {}

export function editorAtoms(
	initial: string,
	services: Layer.Layer<EditorServices>,
) {
	const runtime = Atom.runtime(services);
	const command = Atom.make(buildParsedCommand(initial));
	const descriptions = runtime.fn(describeTokens);

	const explanation = runtime.fn((line: string) =>
		explain(line).pipe(
			Effect.flatMap((text) =>
				text
					? Effect.succeed(text)
					: Effect.fail(
							new EmptyResponse({ message: "Explain returned no result" }),
						),
			),
		),
	);

	const history = runtime.fn(fetchShellHistory);

	const proposal = runtime.fn(
		(input: { kind: "suggest" | "generate"; prompt: string }, get) =>
			Effect.gen(function* () {
				const kind = input.kind === "suggest" ? "Suggest" : "Generate";
				const current = get.registry.get(command).originalCommand;

				const response = yield* input.kind === "suggest"
					? suggest(`${current} # ${input.prompt}`)
					: generateCommand(input.prompt);

				if (!response) {
					return yield* new EmptyResponse({
						message: `${kind} returned no result`,
					});
				}

				get.set(descriptions, Atom.Reset);
				get.set(explanation, Atom.Reset);
				get.set(command, buildParsedCommand(response));
			}),
	);

	const replaceCommand = Atom.fnSync((next: ParsedCommand, get) => {
		get.set(descriptions, Atom.Reset);
		get.set(explanation, Atom.Reset);
		get.set(proposal, Atom.Reset);
		get.set(command, next);
	});

	const trace = runtime.fn(
		(input: { event: string; payload: TracePayload }) =>
			logTrace(input.event, input.payload),
		{
			concurrent: true,
		},
	);

	return {
		command,
		replaceCommand,
		descriptions,
		explanation,
		history,
		proposal,
		trace,
	};
}

export type BuildActions = ReturnType<typeof editorAtoms>;

export const spinnerFrame = Atom.make(
	Stream.iterate(0, (index) => index + 1).pipe(
		Stream.schedule(Schedule.spaced("120 millis")),
	),
	{ initialValue: 0 },
);

export const awaitingSecondG = Atom.fn(() => Effect.sleep("500 millis"));

const isActionFailure = Schema.is(
	Schema.Union([EmptyResponse, ProviderFailure, ProviderResponseError]),
);

export function actionError<A, E>(
	result: AsyncResult.AsyncResult<A, E>,
	fallback: string,
) {
	if (!AsyncResult.isFailure(result) || result.waiting) {
		return null;
	}

	const failure = Cause.findErrorOption(result.cause);

	return isActionFailure(failure.valueOrUndefined)
		? failure.valueOrUndefined.message
		: fallback;
}
