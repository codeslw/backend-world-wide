import {
  chooseService,
  priceNow,
  publishedServices,
  ServiceType,
  withTariffIds,
} from './service-choice';

const tariff = {
  id: 't1',
  titleEn: 'Standard',
  titleRu: 'Стандарт',
  titleUz: 'Standart',
  price: 499,
  currency: 'EUR',
  servicesEn: ['Documents'],
};
const agencyService = { id: 's1', tariffs: [tariff] };
const now = new Date('2026-12-30T12:00:00Z');

describe('chooseService', () => {
  it('is Free Apply when nothing was chosen', () => {
    const chosen = chooseService({ freeApply: true, agencyService });
    expect(chosen).toMatchObject({
      type: ServiceType.FREE_APPLY,
      tariffId: null,
      price: 0,
    });
  });

  it('asks for a tariff where Free Apply is off', () => {
    expect(() => chooseService({ freeApply: false, agencyService })).toThrow(
      'Choose a service',
    );
    expect(() =>
      chooseService(
        { freeApply: false, agencyService },
        { type: ServiceType.FREE_APPLY },
      ),
    ).toThrow('not available');
  });

  it('does not hold back an application where nothing is offered', () => {
    expect(chooseService({ freeApply: false, agencyService: null })).toBeNull();
  });

  it('keeps the name and the price the student saw', () => {
    const discounted = {
      ...tariff,
      discountPercentage: 15,
      discountDeadline: '2026-12-31T00:00:00Z',
    };
    expect(
      chooseService(
        {
          freeApply: true,
          agencyService: { id: 's1', tariffs: [discounted] },
        },
        { type: ServiceType.TARIFF, tariffId: 't1' },
        now,
      ),
    ).toEqual({
      type: ServiceType.TARIFF,
      agencyServiceId: 's1',
      tariffId: 't1',
      titleEn: 'Standard',
      titleRu: 'Стандарт',
      titleUz: 'Standart',
      price: 424,
      listPrice: 499,
      currency: 'EUR',
    });
  });

  it("refuses another university's tariff", () => {
    expect(() =>
      chooseService(
        { freeApply: true, agencyService },
        { type: ServiceType.TARIFF, tariffId: 'other' },
      ),
    ).toThrow('not available');
  });
});

describe('priceNow', () => {
  it('ignores a discount that has ended', () => {
    const old = {
      ...tariff,
      discountPercentage: 50,
      discountDeadline: '2026-12-01T00:00:00Z',
    };
    expect(priceNow(old, now)).toBe(499);
  });
});

describe('withTariffIds', () => {
  it('keeps sent ids, finds missing ones by title and makes the rest', () => {
    const stored = [tariff, { ...tariff, id: 't2', titleEn: 'VIP' }];
    const [vip, standard, fresh] = withTariffIds(
      [
        { titleEn: 'VIP' },
        { id: 't1', titleEn: 'Standard+' },
        { titleEn: 'New' },
      ],
      stored,
    );
    expect(vip.id).toBe('t2');
    expect(standard.id).toBe('t1');
    expect(fresh.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('never gives two tariffs the same id', () => {
    const ids = withTariffIds(
      [
        { titleEn: 'Standard' },
        { id: 't1', titleEn: 'Renamed' },
        { id: 't1', titleEn: 'Copy' },
      ],
      [tariff],
    ).map((t) => t.id);
    expect(ids[1]).toBe('t1');
    expect(new Set(ids).size).toBe(3);
  });
});

describe('publishedServices', () => {
  it('sends tariffs with an id, and none without a price list', () => {
    expect(
      publishedServices({
        freeApply: true,
        agencyService: { id: 's1', tariffs: [tariff, { titleEn: 'no id' }] },
      }),
    ).toEqual([
      expect.objectContaining({ id: 't1', agencyServiceId: 's1', price: 499 }),
    ]);
    expect(publishedServices({ freeApply: true, agencyService: null })).toEqual(
      [],
    );
  });
});
