import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    let statusCode = 500;
    let message: string | string[] = 'Lỗi máy chủ nội bộ';
    let details: Record<string, unknown> = {};
    if (error instanceof HttpException) {
      statusCode = error.getStatus();
      const body = error.getResponse();
      if (typeof body === 'string') message = body;
      else {
        const { message: value, statusCode: _status, error: _name, ...rest } = body as Record<string, unknown>;
        message = (value as string | string[]) ?? error.message;
        details = rest;
      }
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') { statusCode = 404; message = 'Không tìm thấy dữ liệu'; }
      else if (error.code === 'P2002' || error.code === 'P2003') { statusCode = 409; message = 'Dữ liệu trùng hoặc đang được tham chiếu'; }
    }
    if (statusCode === 500) this.logger.error(error instanceof Error ? error.stack : 'Unhandled server error');
    response.status(statusCode).json({ ...details, statusCode, message });
  }
}
