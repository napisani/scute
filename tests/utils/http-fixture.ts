import { Effect } from "effect";

/** Serve a scoped loopback fixture and cancel its request fiber when the client disconnects. */
export function serveFixture<E, R>(
	handle: (request: Request) => Effect.Effect<Response, E, R>,
) {
	return Effect.gen(function* () {
		const context = yield* Effect.context<R>();
		const run = Effect.runPromiseWith(context);

		return yield* Effect.acquireRelease(
			Effect.sync(() =>
				Bun.serve({
					hostname: "127.0.0.1",
					port: 0,
					fetch: (request) => run(handle(request), { signal: request.signal }),
				}),
			),
			(server) => Effect.promise(() => server.stop(true)),
		);
	});
}
