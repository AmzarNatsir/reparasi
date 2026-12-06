/** Error yang aman ditampilkan ke klien. Error lain menjadi 500 tanpa detail. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly errors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (message = 'Data tidak ditemukan') => new AppError(404, message);
export const unauthorized = (message = 'Silakan login terlebih dahulu') => new AppError(401, message);
export const conflict = (message: string) => new AppError(409, message);
export const unprocessable = (message: string, errors?: Record<string, string[]>) =>
  new AppError(422, message, errors);
