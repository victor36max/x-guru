export class EntityNotFoundError extends Error {
  readonly entity: string;
  readonly entityId: string;

  constructor(entity: string, entityId: string) {
    super(`${entity} not found: ${entityId}`);
    this.name = "EntityNotFoundError";
    this.entity = entity;
    this.entityId = entityId;
  }
}

export function requireEntity<T>(row: T | undefined, entity: string, entityId: string): T {
  if (row === undefined) {
    throw new EntityNotFoundError(entity, entityId);
  }
  return row;
}
