import { randomUUID } from 'crypto';
import { InvalidDataException } from '../common/exceptions/app.exceptions';

/** What a student can choose when applying: nothing paid, or one of our tariffs. */
export enum ServiceType {
  FREE_APPLY = 'FREE_APPLY',
  TARIFF = 'TARIFF',
}

/** A tariff as it is kept in `agency_services.tariffs`. */
export interface StoredTariff {
  id?: string;
  titleEn?: string;
  titleRu?: string;
  titleUz?: string;
  price?: number;
  currency?: string;
  servicesEn?: string[];
  servicesRu?: string[];
  servicesUz?: string[];
  discountPercentage?: number | null;
  discountDeadline?: string | null;
}

/** The part of a university that decides what can be chosen for it. */
export interface ServiceSource {
  freeApply: boolean;
  agencyService?: { id: string; tariffs: unknown } | null;
}

/** Kept in `applications.service`, with the price as the student saw it. */
export interface ChosenService {
  type: ServiceType;
  agencyServiceId: string | null;
  tariffId: string | null;
  titleEn: string;
  titleRu: string;
  titleUz: string;
  /** After a discount that was running at that moment. */
  price: number;
  listPrice: number;
  currency: string | null;
}

const FREE_APPLY: ChosenService = {
  type: ServiceType.FREE_APPLY,
  agencyServiceId: null,
  tariffId: null,
  titleEn: 'Free Apply',
  titleRu: 'Free Apply',
  titleUz: 'Free Apply',
  price: 0,
  listPrice: 0,
  currency: null,
};

export const tariffsOf = (value: unknown): StoredTariff[] =>
  Array.isArray(value)
    ? value.filter((t) => t && typeof t === 'object' && !Array.isArray(t))
    : [];

/**
 * Every tariff keeps its id for life, because applications and edu-crm
 * contracts refer to it. A client that doesn't send ids back (an older admin
 * panel) is matched by title, so that saving a price list there keeps them.
 */
export function withTariffIds<T extends { id?: string; titleEn?: string }>(
  tariffs: T[],
  stored: unknown = [],
): (T & { id: string })[] {
  const used = new Set<string>();
  const known = tariffsOf(stored);
  // Ids that were sent come first: a match by title must not take one of them.
  const sent = tariffs.map((tariff) => {
    const id = tariff.id?.trim();
    if (!id || used.has(id)) return undefined;
    used.add(id);
    return id;
  });
  return tariffs.map((tariff, i) => {
    const id =
      sent[i] ??
      known.find((k) => k.id && !used.has(k.id) && k.titleEn === tariff.titleEn)
        ?.id ??
      randomUUID();
    used.add(id);
    return { ...tariff, id };
  });
}

/** What the tariff costs now, with a running discount. The site rounds the same way. */
export function priceNow(tariff: StoredTariff, now = new Date()): number {
  const price = Number(tariff.price) || 0;
  const percent = Number(tariff.discountPercentage) || 0;
  const until = tariff.discountDeadline
    ? new Date(tariff.discountDeadline)
    : null;
  if (percent <= 0 || (until && until < now)) return price;
  return Math.round(price * (1 - percent / 100));
}

/** The tariffs as edu-crm receives them with a university. */
export function publishedServices(source: ServiceSource) {
  const service = source.agencyService;
  if (!service) return [];
  return tariffsOf(service.tariffs)
    .filter((t) => t.id)
    .map((t) => ({
      id: t.id,
      agencyServiceId: service.id,
      titleEn: t.titleEn ?? null,
      titleRu: t.titleRu ?? null,
      titleUz: t.titleUz ?? null,
      price: Number(t.price) || 0,
      currency: t.currency || 'USD',
      servicesEn: t.servicesEn ?? [],
      servicesRu: t.servicesRu ?? [],
      servicesUz: t.servicesUz ?? [],
      discountPercentage: t.discountPercentage ?? null,
      discountDeadline: t.discountDeadline ?? null,
    }));
}

/**
 * Checks the choice against what the university offers and returns what to
 * store. Without a choice it is Free Apply; where that is off, a tariff has to
 * be chosen. Null when the university offers neither.
 */
export function chooseService(
  source: ServiceSource,
  choice?: { type: ServiceType; tariffId?: string | null } | null,
  now = new Date(),
): ChosenService | null {
  const tariffs = tariffsOf(source.agencyService?.tariffs).filter((t) => t.id);

  if (!choice) {
    if (source.freeApply) return { ...FREE_APPLY };
    if (tariffs.length === 0) return null;
    throw new InvalidDataException('Choose a service for this university');
  }
  if (choice.type === ServiceType.FREE_APPLY) {
    if (!source.freeApply) {
      throw new InvalidDataException(
        'Free Apply is not available for this university',
      );
    }
    return { ...FREE_APPLY };
  }
  const tariff = tariffs.find((t) => t.id === choice.tariffId);
  if (!tariff) {
    throw new InvalidDataException(
      'This service is not available for this university',
    );
  }
  const title = tariff.titleEn || tariff.titleRu || tariff.titleUz || '';
  return {
    type: ServiceType.TARIFF,
    agencyServiceId: source.agencyService!.id,
    tariffId: tariff.id!,
    titleEn: title,
    titleRu: tariff.titleRu || title,
    titleUz: tariff.titleUz || title,
    price: priceNow(tariff, now),
    listPrice: Number(tariff.price) || 0,
    currency: tariff.currency || 'USD',
  };
}
