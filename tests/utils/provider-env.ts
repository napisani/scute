import { BunServices } from "@effect/platform-bun";
import { Config, Effect } from "effect";
import type { Reactivity } from "effect/reactivity";
import type { EditorServices } from "../../src/pages/build-actions";
import { fixtureResponse, serveOllama } from "./ollama-fixture";
import { testHome, testLayer, testSettings } from "./settings";

export function runOllamaEval<A, E>(
	program: Effect.Effect<A, E, EditorServices | Reactivity.Reactivity>,
) {
	return Effect.runPromise(
		Effect.gen(function* () {
			const home = yield* testHome;

			const optIn = yield* Config.option(
				Config.String("SCUTE_EVAL_OLLAMA_URL"),
			);

			const url =
				optIn.valueOrUndefined ??
				(yield* serveOllama(fixtureResponse)).url.origin;

			const settings = testSettings(
				{ promptDefaults: { provider: "ollama", model: "qwen3:1.7b" } },
				{ SCUTE_SHELL: "bash", OLLAMA_BASE_URL: url },
				home,
			);

			return yield* program.pipe(Effect.provide(testLayer(settings)));
		}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
	);
}
