import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../errors/app-error.js';
import type { UserRole } from '../repositories/user.repository.js';

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface TokenService {
  sign(payload: TokenPayload): string;
  verify(token: string): TokenPayload;
}

/**
 * JWT-backed implementation of TokenService.
 */
export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string = process.env.JWT_SECRET ?? 'dev-jwt-secret',
    private readonly expiresIn: jwt.SignOptions['expiresIn'] = '1h'
  ) {}

  sign(payload: TokenPayload): string {
    return jwt.sign(payload, this.secret, { expiresIn: this.expiresIn });
  }

  verify(token: string): TokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret);
      if (
        typeof decoded !== 'object' ||
        decoded === null ||
        typeof decoded.sub !== 'string' ||
        typeof decoded.email !== 'string' ||
        (decoded.role !== 'user' && decoded.role !== 'admin')
      ) {
        throw new UnauthorizedError('Invalid token');
      }

      return {
        sub: decoded.sub,
        email: decoded.email,
        role: decoded.role,
      };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}
