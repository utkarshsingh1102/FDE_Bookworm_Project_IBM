import 'dotenv/config';

export const config = {
  get port(): number {
    return Number(process.env.PORT ?? 4000);
  },
  get databaseUrl(): string {
    return process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/bookworm';
  },
  get jwtSecret(): string {
    return process.env.JWT_SECRET ?? 'dev-only-secret-change-me';
  },
  get corsOrigins(): string[] {
    return (process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  },
  jwtExpiresIn: '24h',
  bcryptRounds: 10,
};
