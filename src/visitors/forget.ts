import { Prisma } from '@prisma/client';

/**
 * Deletes what is known about visitors. An empty shell stays for a month: it
 * tells edu-crm to delete its copy (GET /crm/visitors), and then goes too.
 */
export async function forgetVisitors(
  tx: Prisma.TransactionClient,
  where: Prisma.VisitorWhereInput,
): Promise<number> {
  const visitors = await tx.visitor.findMany({
    where: { AND: [where, { deletedAt: null }] },
    select: { id: true },
  });
  const ids = visitors.map(({ id }) => id);
  if (!ids.length) return 0;
  const theirs = { where: { visitorId: { in: ids } } };
  await tx.studyPreference.deleteMany(theirs);
  await tx.visitorInterest.deleteMany(theirs);
  await tx.visitorDay.deleteMany(theirs);
  // A request they left stays, without saying what else they did here.
  await tx.miniApplication.updateMany({ ...theirs, data: { visitorId: null } });
  return tx.$executeRaw`
    UPDATE "visitors" SET
      "tokenHash" = 'deleted:' || "id", "deletedAt" = now() AT TIME ZONE 'UTC',
      "userId" = NULL, "locale" = NULL, "device" = NULL, "browser" = NULL,
      "os" = NULL, "timezone" = NULL, "source" = 'hidden',
      "referrerHost" = NULL, "utmSource" = NULL, "utmMedium" = NULL,
      "utmCampaign" = NULL, "landingPath" = NULL, "lastSource" = NULL,
      "quizShownAt" = NULL, "quizStartedAt" = NULL, "quizStep" = 0,
      "quizCompletedAt" = NULL, "quizDismissedAt" = NULL,
      "matchesViewedAt" = NULL, "requestedAt" = NULL, "signedUpAt" = NULL,
      "signedInAt" = NULL, "appliedAt" = NULL, "matchResult" = NULL
    WHERE "id" IN (${Prisma.join(ids)})`;
}
