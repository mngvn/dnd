import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { CampaignState } from '@/game/campaign/state';

/**
 * Row-level security is on for every table with no policies, so Supabase's public API can
 * read nothing. Only this server, which connects directly, can touch the data.
 */
const created = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: created,
}).enableRLS();

export const campaigns = pgTable('campaigns', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  hostId: uuid('host_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  state: jsonb('state').$type<CampaignState>().notNull(),
  /** Goes up by one on every save. Saves that expected an older number are retried. */
  version: integer('version').notNull().default(1),
  createdAt: created,
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const members = pgTable(
  'members',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: created,
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.userId] }),
    index('members_user_idx').on(t.userId),
  ],
).enableRLS();

export const apiKeys = pgTable('api_keys', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  ciphertext: text('ciphertext').notNull(),
  /** The last four characters, so the owner can tell which key it is. */
  hint: text('hint').notNull(),
  createdAt: created,
}).enableRLS();

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    costMicros: bigint('cost_micros', { mode: 'number' }).notNull(),
    createdAt: created,
  },
  (t) => [index('ai_usage_campaign_idx').on(t.campaignId, t.createdAt)],
).enableRLS();

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    window: bigint('window', { mode: 'number' }).notNull(),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.window] })],
).enableRLS();
