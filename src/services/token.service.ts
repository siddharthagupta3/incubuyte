import jwt from 'jsonwebtoken';
import type { UserRole } from '../repositories/user.repository.js';

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface TokenService {
  sign(payload: TokenPayload): string;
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
}
