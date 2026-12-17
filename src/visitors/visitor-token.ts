import { createHash, randomBytes } from 'crypto';
import type { CookieOptions, Request, Response } from 'express';

/**
 * The key a browser is recognised by: 256 random bits in a cookie that scripts
 * cannot read. The database keeps only its hash, so nobody who reads the
 * database can pose as a visitor.
 */

export const VISITOR_COOKIE = 'ww_visitor';

/** As long as browsers keep a cookie at all. Every visit starts it anew. */
export const VISITOR_DAYS = 400;

const PATTERN = new RegExp(`(?:^|;\\s*)${VISITOR_COOKIE}=([\\w-]{43})(?:;|$)`);

// Lax: the site and the API share a domain, and no other site can use it.
const options = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/api/v1',
});

export const newToken = () => randomBytes(32).toString('base64url');

export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export const readToken = (req: Pick<Request, 'headers'>): string | undefined =>
  PATTERN.exec(req.headers.cookie ?? '')?.[1];

export const writeToken = (res: Response, token: string) =>
  res.cookie(VISITOR_COOKIE, token, {
    ...options(),
    maxAge: VISITOR_DAYS * 24 * 60 * 60 * 1000,
  });

export const clearToken = (res: Response) =>
  res.clearCookie(VISITOR_COOKIE, options());
