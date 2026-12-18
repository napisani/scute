import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect } from "effect";
import { fixtureResponse, serveOllama } from "../../tests/utils/ollama-fixture";

BunRuntime.runMain(
	Effect.gen(function* () {
		const server = yield* serveOllama(fixtureResponse);

		yield* Console.log(server.url.origin);

		return yield* Effect.never;
	}).pipe(Effect.scoped),
);
