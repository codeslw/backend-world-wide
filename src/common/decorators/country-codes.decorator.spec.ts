import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UniversityFilterDto } from '../../universities/dto/university-filter.dto';
import { UniversityProgramFilterDto } from '../../university-programs/dto/university-program-filter.dto';

// The same options as in main.ts.
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  transformOptions: { enableImplicitConversion: true },
});

describe.each([
  ['universities', UniversityFilterDto],
  ['university programs', UniversityProgramFilterDto],
])('countryCode filter of %s', (_name, metatype) => {
  const read = (countryCode?: unknown) =>
    pipe.transform(countryCode === undefined ? {} : { countryCode }, {
      type: 'query',
      metatype,
    });

  it.each<[unknown, number[]]>([
    ['616', [616]],
    [616, [616]],
    [
      ['616', '276'],
      [616, 276],
    ],
    [
      [616, 276],
      [616, 276],
    ],
    ['616,276', [616, 276]],
    [{ 0: '616', 1: '276' }, [616, 276]],
    [['616', '616'], [616]],
  ])('reads %j', async (input, expected) => {
    expect((await read(input)).countryCode).toEqual(expected);
  });

  it('is left out when not given or empty', async () => {
    expect((await read()).countryCode).toBeUndefined();
    expect((await read('')).countryCode).toBeUndefined();
  });

  it('refuses anything that is not a whole number', async () => {
    await expect(read('abc')).rejects.toThrow(BadRequestException);
    await expect(read(['616', '1.5'])).rejects.toThrow(BadRequestException);
  });
});
