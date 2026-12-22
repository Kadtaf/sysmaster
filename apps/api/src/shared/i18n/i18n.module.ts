import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { LocalizedErrorsFilter } from './localized-errors.filter';
import { LocalizedResponsesInterceptor } from './localized-responses.interceptor';

/** Messages de l'API en français ou en anglais, selon Accept-Language (voir messages-en.ts). */
@Global()
@Module({
  providers: [
    { provide: APP_FILTER, useClass: LocalizedErrorsFilter },
    { provide: APP_INTERCEPTOR, useClass: LocalizedResponsesInterceptor },
  ],
})
export class I18nModule {}
