import { INestApplication, RequestMethod } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
export const API_VERSION = '1.0.0';
export function buildApiDocument(app: INestApplication) {
  const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('V-ACT Assessment API').setVersion(API_VERSION)
    .setDescription('API đóng băng bản nộp cuối. Prerequisite >=1300 Elo; submit retry an toàn; lỗi theo statusCode/message.')
    .addBearerAuth().build());
  // Reflect actual guard metadata so public reads are not documented as private.
  for (const module of app.get(ModulesContainer).values()) {
    for (const controller of module.controllers.values()) {
      const type = controller.metatype;
      if (!type) continue;
      for (const name of Object.getOwnPropertyNames(type.prototype)) {
        const method = type.prototype[name];
        if (typeof method !== 'function') continue;
        const suffix = Reflect.getMetadata(PATH_METADATA, method);
        const verb = Reflect.getMetadata(METHOD_METADATA, method);
        if (suffix === undefined || verb === undefined) continue;
        const prefix = Reflect.getMetadata(PATH_METADATA, type) ?? '';
        const path = '/api/' + [prefix, suffix].filter((part) => part && part !== '/').join('/');
        const operation = document.paths[path.replace(/:(\w+)/g, '{$1}')]?.[RequestMethod[verb].toLowerCase() as 'get'];
        if (!operation) continue;
        const guards = [...(Reflect.getMetadata(GUARDS_METADATA, type) ?? []), ...(Reflect.getMetadata(GUARDS_METADATA, method) ?? [])];
        operation.security = guards.some((guard) => guard.name !== 'OptionalJwtGuard') ? [{ bearer: [] }] : [];
        for (const code of ['400','401','403','404','409','429','503']) operation.responses[code] ??= { description: 'Lỗi; body có statusCode và message' };
      }
    }
  }
  return document;
}
