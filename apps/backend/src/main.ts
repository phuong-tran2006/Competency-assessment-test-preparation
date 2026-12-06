import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApplication } from './common/configure-app';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApplication(app);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '0.0.0.0');
}
bootstrap().catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
