import { expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Effect } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { buildParsedCommand } from "../../src/core/shells";
import { describeTokens } from "../../src/core/token-descriptions";
import { editorAtoms } from "../../src/pages/build-actions";
import { fixtureResponse, serveOllama } from "../utils/ollama-fixture";
import { testHome, testLayer, testSettings } from "../utils/settings";

it("loads descriptions, clears on same-length edits and reloads cached results", () =>
	Effect.runPromise(
		Effect.gen(function* () {
			const home = yield* testHome;
			const server = yield* serveOllama(fixtureResponse);

			const layer = testLayer(
				testSettings(
					{ promptDefaults: { provider: "ollama" } },
					{ OLLAMA_BASE_URL: server.url.origin },
					home,
				),
			);

			const command = buildParsedCommand("echo hello");
			const actions = editorAtoms(command.originalCommand, layer);

			const registry = yield* Effect.acquireRelease(
				Effect.sync(() => AtomRegistry.make()),
				(instance) => Effect.sync(() => instance.dispose()),
			);

			registry.mount(actions.descriptions);
			registry.set(actions.descriptions, command);

			const result = yield* AtomRegistry.getResult(
				registry,
				actions.descriptions,
				{ suspendOnWaiting: true },
			);

			expect(result.descriptions).toEqual(["Token echo", "Token hello"]);
			expect(result.diagnostics?.llmReceivedLength).toBe(2);
			registry.set(actions.replaceCommand, buildParsedCommand("echo other"));
			expect(AsyncResult.isInitial(registry.get(actions.descriptions))).toBe(
				true,
			);
			registry.set(actions.descriptions, command);

			const cached = yield* AtomRegistry.getResult(
				registry,
				actions.descriptions,
				{ suspendOnWaiting: true },
			);

			expect(cached).toEqual({
				descriptions: result.descriptions,
				diagnostics: null,
				providerError: null,
				retryable: false,
			});
			registry.set(actions.descriptions, Atom.Reset);
			expect(AsyncResult.isInitial(registry.get(actions.descriptions))).toBe(
				true,
			);
		}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
	));

it("repairs missing and duplicate indices without overwriting static descriptions", () =>
	Effect.runPromise(
		Effect.gen(function* () {
			const home = yield* testHome;

			const server = yield* serveOllama((chat) =>
				chat.format
					? Effect.succeed(
							JSON.stringify({
								descriptions: [
									{ index: 0, description: "Echo text" },
									{ index: 0, description: "Duplicate" },
									{ index: 1, description: "Model help" },
									{ index: 7, description: "Extra" },
								],
							}),
						)
					: Effect.succeed("initial"),
			);

			const settings = testSettings(
				{ promptDefaults: { provider: "ollama" } },
				{ OLLAMA_BASE_URL: server.url.origin },
				home,
			);

			const result = yield* describeTokens(
				buildParsedCommand("echo --help hello"),
			).pipe(Effect.provide(testLayer(settings)));

			expect(result.descriptions).toEqual([
				"Echo text",
				"Display help information",
				"(no description available)",
			]);
			expect(result.diagnostics).toMatchObject({
				llmRepaired: true,
				missingIndices: [2],
				duplicateIndices: [0],
				extraIndices: [7],
			});
		}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
	));

for (const failure of ["HTTP", "missing index"] as const) {
	it(`retries ${failure} without caching the fallback`, () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const home = yield* testHome;
				let attempts = 0;

				const server = yield* serveOllama((chat) =>
					Effect.suspend(() => {
						attempts += 1;

						if (attempts !== 1) {
							return fixtureResponse(chat);
						}

						return failure === "HTTP"
							? Effect.fail(new Response("fixture error", { status: 503 }))
							: Effect.succeed(
									JSON.stringify({
										descriptions: [{ index: 1, description: "" }],
									}),
								);
					}),
				);

				const layer = testLayer(
					testSettings(
						{ promptDefaults: { provider: "ollama" } },
						{ OLLAMA_BASE_URL: server.url.origin },
						home,
					),
				);

				const query = describeTokens(buildParsedCommand("echo --help")).pipe(
					Effect.provide(layer),
				);

				const first = yield* query;
				const second = yield* query;

				expect(first.providerError).toBe(
					failure === "HTTP" ? "ollama returned HTTP 503" : null,
				);
				expect(first.retryable).toBe(true);
				expect(first.descriptions).toEqual([
					"(no description available)",
					"Display help information",
				]);
				expect(second.providerError).toBeNull();
				expect(second.descriptions).toEqual([
					"Token echo",
					"Display help information",
				]);
				expect(attempts).toBe(2);
			}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
		));
}
