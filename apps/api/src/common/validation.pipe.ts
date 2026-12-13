import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from "@nestjs/common";

export interface ValidatableConstructor<T = unknown> {
  validate(input: unknown): T;
}

function hasValidate(metatype: unknown): metatype is ValidatableConstructor {
  return (
    typeof metatype === "function" &&
    "validate" in metatype &&
    typeof (metatype as { validate?: unknown }).validate === "function"
  );
}

@Injectable()
export class GlobalValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (hasValidate(metadata.metatype)) {
      return metadata.metatype.validate(value);
    }
    if (metadata.type === "body" && metadata.metatype && (value === null || value === undefined)) {
      throw new BadRequestException("Request body is required");
    }
    return value;
  }
}
