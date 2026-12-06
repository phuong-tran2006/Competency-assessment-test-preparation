import type { Pool } from 'pg';
export function dropProofDatabase(admin: Pool, name: string): Promise<void>;
