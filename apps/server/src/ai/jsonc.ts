function findLineCommentEnd(input: string, start: number): number {
  let i = start + 2;
  while (i < input.length && input[i] !== "\n") {
    i += 1;
  }
  return i;
}

function findBlockCommentEnd(input: string, start: number): number {
  let i = start + 2;
  while (i < input.length && !(input[i] === "*" && input[i + 1] === "/")) {
    i += 1;
  }
  return i + 2;
}

function stripComments(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i] ?? "";
    const next = input[i + 1] ?? "";
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
    } else if (ch === "/" && next === "/") {
      i = findLineCommentEnd(input, i);
    } else if (ch === "/" && next === "*") {
      i = findBlockCommentEnd(input, i);
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

function isTrailingComma(input: string, commaIndex: number): boolean {
  let lookahead = commaIndex + 1;
  while (lookahead < input.length && /\s/u.test(input[lookahead] ?? "")) {
    lookahead += 1;
  }
  const follower = input[lookahead];
  return follower === "}" || follower === "]";
}

function stripTrailingCommas(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? "";
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === "," && isTrailingComma(input, i)) {
      continue;
    } else {
      out += ch;
    }
  }
  return out;
}

export function stripJsoncCommentsAndTrailingCommas(text: string): string {
  return stripTrailingCommas(stripComments(text));
}

export function parseJsonc(text: string): unknown {
  const cleaned = stripJsoncCommentsAndTrailingCommas(text).trim();
  if (cleaned.length === 0) {
    return {};
  }
  return JSON.parse(cleaned) as unknown;
}
