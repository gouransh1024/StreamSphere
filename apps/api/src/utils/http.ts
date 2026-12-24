export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(res: any, data: T, meta?: Record<string, unknown>, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    meta: {
      requestId: res.req?.requestId || null,
      timestamp: new Date().toISOString(),
      ...meta,
    },
  });
}

export function fail(res: any, statusCode: number, code: string, message: string, details?: unknown) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message, details },
    meta: {
      requestId: res.req?.requestId || null,
      timestamp: new Date().toISOString(),
    },
  });
}
