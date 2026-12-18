import { SqliteClient } from "@effect/sql-sqlite-bun";
import { Clock, Effect, Schema } from "effect";
import { privateCacheFile } from "./private-cache";
import type { ParsedCommand } from "./shells/common";

const EVICTION_THRESHOLD_MS = 30 * 24 * 60 * 60 * 1000;

const Rows = Schema.Array(
	Schema.Struct({ token_index: Schema.Int, description: Schema.String }),
);

export const openDescriptionCache = Effect.fn("openDescriptionCache")(
	function* () {
		const filename = yield* privateCacheFile("scute.sqlite");

		const sql = yield* SqliteClient.make({
			filename,
			disableWAL: true,
		});

		yield* sql`CREATE TABLE IF NOT EXISTS token_descriptions (
		command TEXT NOT NULL,
		source_hash TEXT NOT NULL,
		token_index INTEGER NOT NULL,
		token_value TEXT NOT NULL,
		description TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		PRIMARY KEY (command, source_hash, token_index)
	)`;

		const read = Effect.fn("DescriptionCache.read")(function* (
			parsed: ParsedCommand,
			hash: string,
		) {
			const rows = yield* sql`
			SELECT token_index, description FROM token_descriptions
			WHERE command = ${parsed.originalCommand} AND source_hash = ${hash}
			ORDER BY token_index ASC
		`;

			const decoded = yield* Schema.decodeUnknownEffect(Rows)(rows);

			if (
				!decoded.length ||
				decoded.length !== parsed.tokens.length ||
				decoded.some((row, index) => row.token_index !== index)
			) {
				return null;
			}

			return decoded.map((row) => row.description);
		});

		const write = Effect.fn("DescriptionCache.write")(function* (
			parsed: ParsedCommand,
			hash: string,
			descriptions: string[],
		) {
			const now = yield* Clock.currentTimeMillis;
			yield* sql.withTransaction(
				Effect.gen(function* () {
					yield* sql`DELETE FROM token_descriptions WHERE created_at < ${now - EVICTION_THRESHOLD_MS}`;
					yield* Effect.forEach(
						parsed.tokens,
						(token, index) => sql`
				INSERT OR REPLACE INTO token_descriptions
				(command, source_hash, token_index, token_value, description, created_at)
				VALUES (${parsed.originalCommand}, ${hash}, ${index}, ${token}, ${descriptions[index] ?? ""}, ${now})
			`,
						{ discard: true },
					);
				}),
			);
		});

		return { read, write };
	},
);
