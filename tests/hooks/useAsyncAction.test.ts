import { describe, expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Deferred, Effect } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { buildParsedCommand } from "../../src/core/shells";
import {
	actionError,
	type BuildActions,
	editorAtoms,
} from "../../src/pages/build-actions";
import { serveOllama } from "../utils/ollama-fixture";
import { testHome, testLayer, testSettings } from "../utils/settings";

function runEditorTest<E, R>(
	test: (input: {
		actions: BuildActions;
		registry: AtomRegistry.AtomRegistry;
		started: Deferred.Deferred<void>;
		aborted: Deferred.Deferred<void>;
		completed: Deferred.Deferred<void>;
		release: Deferred.Deferred<void>;
	}) => Effect.Effect<void, E, R>,
) {
	return Effect.gen(function* () {
		const started = yield* Deferred.make<void>();
		const aborted = yield* Deferred.make<void>();
		const completed = yield* Deferred.make<void>();
		const release = yield* Deferred.make<void>();

		const server = yield* serveOllama((chat) =>
			Effect.gen(function* () {
				const prompt = chat.messages.find(
					(message) => message.role === "user",
				)?.content;

				if (prompt === "slow") {
					yield* Deferred.succeed(started, undefined);

					return yield* Effect.never.pipe(
						Effect.onInterrupt(() => Deferred.succeed(aborted, undefined)),
					);
				}

				if (prompt === "late-success" || prompt === "late-failure") {
					return yield* Effect.gen(function* () {
						yield* Deferred.succeed(started, undefined);
						yield* Deferred.await(release);

						if (prompt === "late-failure") {
							return yield* Effect.fail(
								new Response("late error", { status: 503 }),
							);
						}

						return "echo stale";
					}).pipe(
						Effect.ensuring(Deferred.succeed(completed, undefined)),
						Effect.uninterruptible,
					);
				}

				if (prompt === "empty") {
					return "";
				}

				if (prompt === "failure") {
					return yield* Effect.fail(
						new Response("fixture failure", { status: 503 }),
					);
				}

				return "echo next";
			}),
		);

		const home = yield* testHome;

		const actions = editorAtoms(
			"echo initial",
			testLayer(
				testSettings(
					{ promptDefaults: { provider: "ollama" } },
					{ OLLAMA_BASE_URL: server.url.origin },
					home,
				),
			),
		);

		const registry = yield* Effect.acquireRelease(
			Effect.sync(() => AtomRegistry.make()),
			(instance) => Effect.sync(() => instance.dispose()),
		);

		const unmount = registry.mount(actions.proposal);
		registry.mount(actions.command);

		return yield* test({
			actions,
			registry,
			started,
			aborted,
			completed,
			release,
		}).pipe(
			Effect.ensuring(
				Effect.andThen(
					Deferred.succeed(release, undefined),
					Effect.sync(unmount),
				),
			),
		);
	}).pipe(
		Effect.scoped,
		Effect.timeout("5 seconds"),
		Effect.provide(BunServices.layer),
	);
}

describe("editor proposal atoms", () => {
	it("shows pending then publishes the completed command", () =>
		Effect.runPromise(
			runEditorTest(({ actions, registry }) =>
				Effect.gen(function* () {
					registry.set(actions.proposal, { kind: "generate", prompt: "fast" });
					expect(registry.get(actions.proposal).waiting).toBe(true);
					yield* AtomRegistry.getResult(registry, actions.proposal, {
						suspendOnWaiting: true,
					});
					expect(registry.get(actions.proposal).waiting).toBe(false);
					expect(registry.get(actions.command).originalCommand).toBe(
						"echo next",
					);
				}),
			),
		));

	for (const [prompt, message] of [
		["empty", "Generate returned no result"],
		["failure", "ollama returned HTTP 503"],
	] as const) {
		it(`reports ${prompt} and keeps the existing command`, () =>
			Effect.runPromise(
				runEditorTest(({ actions, registry }) =>
					Effect.gen(function* () {
						registry.set(actions.proposal, { kind: "generate", prompt });
						yield* AtomRegistry.getResult(registry, actions.proposal, {
							suspendOnWaiting: true,
						}).pipe(Effect.ignore);
						expect(registry.get(actions.proposal).waiting).toBe(false);
						expect(actionError(registry.get(actions.proposal), "failed")).toBe(
							message,
						);
						expect(registry.get(actions.command).originalCommand).toBe(
							"echo initial",
						);
					}),
				),
			));
	}

	it("does not apply an older generation over a newer suggestion", () =>
		Effect.runPromise(
			runEditorTest(({ actions, registry, started, aborted }) =>
				Effect.gen(function* () {
					registry.set(actions.proposal, { kind: "generate", prompt: "slow" });
					yield* Deferred.await(started);
					registry.set(actions.proposal, { kind: "suggest", prompt: "fast" });
					yield* AtomRegistry.getResult(registry, actions.proposal, {
						suspendOnWaiting: true,
					});
					yield* Deferred.await(aborted);
					expect(registry.get(actions.command).originalCommand).toBe(
						"echo next",
					);
				}),
			),
		));

	it("cancels pending work when the user edits the current command", () =>
		Effect.runPromise(
			runEditorTest(({ actions, registry, started, aborted }) =>
				Effect.gen(function* () {
					registry.set(actions.proposal, { kind: "generate", prompt: "slow" });
					yield* Deferred.await(started);
					registry.set(actions.replaceCommand, buildParsedCommand("echo edit"));
					yield* Deferred.await(aborted);
					expect(AsyncResult.isInitial(registry.get(actions.proposal))).toBe(
						true,
					);
					expect(registry.get(actions.command).originalCommand).toBe(
						"echo edit",
					);
				}),
			),
		));

	it("clears loading and permits retry after explicit reset", () =>
		Effect.runPromise(
			runEditorTest(({ actions, registry, started, aborted }) =>
				Effect.gen(function* () {
					registry.set(actions.proposal, { kind: "generate", prompt: "slow" });
					yield* Deferred.await(started);
					registry.set(actions.proposal, Atom.Reset);
					expect(registry.get(actions.proposal).waiting).toBe(false);
					yield* Deferred.await(aborted);
					registry.set(actions.proposal, { kind: "generate", prompt: "retry" });
					yield* AtomRegistry.getResult(registry, actions.proposal, {
						suspendOnWaiting: true,
					});
					expect(registry.get(actions.command).originalCommand).toBe(
						"echo next",
					);
				}),
			),
		));

	for (const outcome of ["late-success", "late-failure"]) {
		it(`keeps the edited command after the server finishes ${outcome}`, () =>
			Effect.runPromise(
				runEditorTest(({ actions, registry, started, completed, release }) =>
					Effect.gen(function* () {
						registry.set(actions.proposal, {
							kind: "generate",
							prompt: outcome,
						});
						yield* Deferred.await(started);
						registry.set(
							actions.replaceCommand,
							buildParsedCommand("echo edited"),
						);
						yield* Deferred.succeed(release, undefined);
						yield* Deferred.await(completed);

						expect(registry.get(actions.command).originalCommand).toBe(
							"echo edited",
						);
						expect(AsyncResult.isInitial(registry.get(actions.proposal))).toBe(
							true,
						);
					}),
				),
			));
	}
});
