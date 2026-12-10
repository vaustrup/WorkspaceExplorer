export class LoadError extends Error {
  // HTTP status of the failed request, if the server answered at all
  constructor(message: string, public status?: number) {
    super(message);
  }
}
