import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { GlobalValidationPipe } from "./common/validation.pipe";
import { ConfigService } from "./config/config.service";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  const config = app.get(ConfigService);
  app.useGlobalPipes(new GlobalValidationPipe());
  await app.listen(config.port);
}

void bootstrap();
