import { getBashInitScript } from "./bash";
import {
	joinTokensCommon,
	type ParsedCommand,
	tokenizeWithShellQuote,
} from "./common";
import { getShInitScript } from "./sh";
import { getZshInitScript } from "./zsh";

export {
	joinTokensCommon as joinTokens,
	parseCommand as parseTokens,
	tokenizeWithShellQuote as tokenizeInput,
} from "./common";

export const initScripts = {
	bash: getBashInitScript,
	sh: getShInitScript,
	zsh: getZshInitScript,
};

export function buildParsedCommand(command: string): ParsedCommand {
	return { tokens: tokenizeWithShellQuote(command), originalCommand: command };
}

export function rebuildParsedCommandFromTokens(
	tokens: string[],
): ParsedCommand {
	return buildParsedCommand(joinTokensCommon(tokens));
}
