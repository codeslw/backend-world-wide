import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional } from 'class-validator';

/**
 * One country or several: `?countryCode=1`, `?countryCode=1&countryCode=2` or
 * `?countryCode=1,2`, and a number or a list in a JSON body.
 */
function toCodeList(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  // The query parser turns a very long repeated parameter into an object.
  const items = Array.isArray(value)
    ? value
    : typeof value === 'object'
      ? Object.values(value)
      : String(value).split(',');
  const codes = items.filter((item) => item !== '').map(Number);
  return codes.length ? [...new Set(codes)] : undefined;
}

export function CountryCodesFilter() {
  return applyDecorators(
    ApiPropertyOptional({
      description:
        'Country codes. Accepts one value, a repeated param or a comma-separated list.',
      isArray: true,
      type: [Number],
    }),
    IsOptional(),
    // Read from the source object: implicit conversion would get there first.
    Transform(({ obj, key }) => toCodeList(obj[key])),
    IsArray(),
    ArrayMaxSize(300),
    IsInt({ each: true }),
  );
}
