import { INestApplication, ValidationPipe } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import type { Request, Response, NextFunction } from 'express';
import { HttpErrorFilter } from './http-error.filter';
import { rateLimit } from './rate-limit';
import { buildApiDocument } from './api-contract';

export function validateProductionEnvironment(env = process.env) {
  if (env.NODE_ENV !== 'production') return;
  const origins = (env.CORS_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (!origins.length || origins.some((origin) => { try { return new URL(origin).origin !== origin || !origin.startsWith('https://'); } catch { return true; } })) throw new Error('Production requires exact HTTPS CORS_ORIGINS');
  if ((env.JWT_SECRET?.length ?? 0) < 32 || /replace-with|change.?me|test.secret/i.test(env.JWT_SECRET ?? '')) throw new Error('Production requires a unique JWT_SECRET of at least 32 characters');
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(env.JWT_EXPIRES_IN ?? '');
  const seconds = match ? Number(match[1]) * ({ s: 1, m: 60, h: 3600, d: 86400 }[match[2]] ?? Infinity) : Infinity;
  if (seconds > 86400) throw new Error('Production JWT_EXPIRES_IN must be between 1s and 1d');
}

export function configureApplication(app: INestApplication) {
  validateProductionEnvironment();
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new HttpErrorFilter());
  app.setGlobalPrefix('api');
  app.enableCors({ origin: origins.length ? origins : ['http://localhost:5173', 'http://127.0.0.1:5173'], credentials: false });
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const docs = req.path.startsWith('/api/docs');
    res.setHeader('Content-Security-Policy', docs ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" : "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use('/api/auth', rateLimit(process.env.NODE_ENV === 'production' ? 20 : 300));
  app.use('/api/users/me/recommendations', rateLimit(60));
  app.use('/api/mastery/recommendations', rateLimit(60));
  if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_API_DOCS === 'true') {
    const document = buildApiDocument(app);
    SwaggerModule.setup('api/docs', app, document, { jsonDocumentUrl: 'api/openapi.json', swaggerOptions: { persistAuthorization: false } });
  }
}
