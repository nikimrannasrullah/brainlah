/** An expected, user-facing game error with a machine-readable code (translated on the client). */
export class GameError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'GameError';
  }
}
