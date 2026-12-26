export { EntityNotFoundError, requireEntity } from "./not-found-error.js";

export class DbConstraintError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "DbConstraintError";
    this.code = code;
  }
}

export function requireRow<T>(row: T | undefined, code: string, message: string): T {
  if (row === undefined) {
    throw new DbConstraintError(code, message);
  }
  return row;
}
