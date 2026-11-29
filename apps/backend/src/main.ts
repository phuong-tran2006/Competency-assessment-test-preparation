import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { HttpErrorFilter } from './common/http-error.filter';
import { rateLimit } from './common/rate-limit';
import type { Request, Response, NextFunction } from 'express';

async function bootstrap() {
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (process.env.NODE_ENV === 'production') {
    if (!origins.length || origins.includes('*')) throw new Error('Production requires explicit CORS_ORIGINS');
    if ((process.env.JWT_SECRET?.length ?? 0) < 32) throw new Error('Production requires JWT_SECRET of at least 32 characters');
    if (!process.env.JWT_EXPIRES_IN) throw new Error('Production requires JWT_EXPIRES_IN');
  }
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new HttpErrorFilter());
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: origins.length ? origins : ['http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: false,
  });
  // No proxy trust by default: configure a trusted ingress before using forwarded IPs.
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use('/api/auth', rateLimit(20));
  app.use('/api/users/me/recommendations', rateLimit(60));
  app.use('/api/mastery/recommendations', rateLimit(60));
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
