import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database.module';
import { PayoutAccount, PayoutAccountRepository } from '../application/payout-account.service';

type Row = { stripe_account_id: string; payouts_enabled: boolean };
const toAccount = (r: Row): PayoutAccount => ({ accountId: r.stripe_account_id, payoutsEnabled: r.payouts_enabled });

@Injectable()
export class PgPayoutAccountRepository extends PayoutAccountRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async get(userId: string): Promise<PayoutAccount | null> {
    const { rows } = await this.db.query<Row>(`SELECT stripe_account_id, payouts_enabled FROM billing.payout_accounts WHERE user_id = $1`, [userId]);
    return rows[0] ? toAccount(rows[0]) : null;
  }

  async create(userId: string, accountId: string): Promise<PayoutAccount> {
    await this.db.query(
      `INSERT INTO billing.payout_accounts (user_id, stripe_account_id) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`,
      [userId, accountId],
    );
    return (await this.get(userId))!;
  }

  async setPayoutsEnabled(userId: string, enabled: boolean): Promise<void> {
    await this.db.query(`UPDATE billing.payout_accounts SET payouts_enabled = $2 WHERE user_id = $1 AND payouts_enabled <> $2`, [userId, enabled]);
  }
}
