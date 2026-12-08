import { sql, type SQL } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import type { PlanLayers, PlanOpening, PlanPillar, PlanWall } from '../plans/plan-shapes';
import type { Recurrence, WeekendRule } from '../recurring/recurrence';
import type { RuleActions, RuleGroup, RuleSchedule, RuleTrigger } from '../rules/rule-types';
import type { StoredPreferences } from '../users/preferences';

const tsvector = customType<{ data: string }>({
  dataType: () => 'tsvector',
});

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const userRole = pgEnum('user_role', ['admin', 'it', 'standard']);
export const authSource = pgEnum('auth_source', ['local', 'ldap', 'oidc']);
export const itemType = pgEnum('item_type', ['incident', 'task']);
/** Ziel-Status je Typ (siehe STATUS_TARGETS in status-rules.ts) */
export const statusTarget = pgEnum('status_target', ['start', 'reply', 'close', 'reject', 'waiting']);
export const priority = pgEnum('priority', ['high', 'normal', 'low']);
export const itemSource = pgEnum('item_source', ['mail', 'portal', 'internal']);
export const entryKind = pgEnum('entry_kind', ['reply', 'note', 'status', 'type', 'change']);
/** oauth2 = App-Zugriff (Client Credentials), microsoft = Anmeldung mit einem Microsoft-Konto, Abruf und Versand über Microsoft Graph */
export const mailAuth = pgEnum('mail_auth', ['password', 'oauth2', 'microsoft']);
export const mailDirection = pgEnum('mail_direction', ['in', 'out']);
/** relates = bezieht sich auf (beidseitig), fixes = from behebt to, duplicate = from ist Duplikat von to */
export const linkKind = pgEnum('link_kind', ['relates', 'fixes', 'duplicate']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Vor- und Nachname für Platzhalter in Mails und Textbausteinen; AD-Konten aus givenName/sn, sonst aus dem Namen geschätzt */
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  /** Immer in Kleinbuchstaben gespeichert. */
  email: text('email').notNull().unique(),
  role: userRole('role').notNull().default('standard'),
  /** LDAP: Rolle von Hand festgelegt, gilt statt der AD-Gruppen auch bei der Anmeldung */
  roleManual: boolean('role_manual').notNull().default(false),
  authSource: authSource('auth_source').notNull().default('local'),
  passwordHash: text('password_hash'),
  ldapDn: text('ldap_dn'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  /** Zuletzt aktiv: Anfragen mit Sitzung ausser automatischem Nachladen, auf die Minute genau (SessionService.touch) */
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
  /** Einstellungen des Benutzers (Board oder Liste, Vorgang als Seite oder Fenster), siehe users/preferences.ts */
  preferences: jsonb('preferences').$type<StoredPreferences>().notNull().default({}),
});

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 des Session-Tokens, das Token selbst wird nicht gespeichert. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** «Als dieser Benutzer arbeiten»: der Admin, der die Sitzung gestartet hat (sonst null) */
    impersonatorId: uuid('impersonator_id').references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

/** Microsoft Graph: Stand des Abrufs eines Postfachs. Gilt nur für die Einstellungen, aus denen «key» gebildet ist. */
export interface GraphSync {
  /** Adresse, Ordner, Startzeitpunkt und angemeldetes Konto beim Abruf */
  key: string;
  /** Pfad zum Postfach: «me» oder «users/<adresse>» */
  user: string;
  /** Nächster Aufruf der Delta-Abfrage (nächste Seite oder Delta-Link), null = von vorne */
  link: string | null;
}

export const mailboxes = pgTable('mailboxes', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Absenderadresse, immer in Kleinbuchstaben. */
  address: text('address').notNull().unique(),
  active: boolean('active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  /** Mails abrufen (Entscheid vom 30.10.2026): aus = kein Abruf, auch nicht «Jetzt abrufen»; der Versand läuft weiter */
  fetchEnabled: boolean('fetch_enabled').notNull().default(true),
  imapHost: text('imap_host').notNull(),
  imapPort: integer('imap_port').notNull().default(993),
  imapSecure: boolean('imap_secure').notNull().default(true),
  imapFolder: text('imap_folder').notNull().default('INBOX'),
  smtpHost: text('smtp_host').notNull(),
  smtpPort: integer('smtp_port').notNull().default(587),
  /** tls = implizites TLS (465), starttls, none */
  smtpSecurity: text('smtp_security').notNull().default('starttls'),
  authType: mailAuth('auth_type').notNull().default('password'),
  username: text('username').notNull(),
  passwordEnc: text('password_enc'),
  oauthTokenUrl: text('oauth_token_url'),
  oauthClientId: text('oauth_client_id'),
  oauthClientSecretEnc: text('oauth_client_secret_enc'),
  oauthScope: text('oauth_scope'),
  /** Anmeldung mit Microsoft: Refresh-Token (verschlüsselt) und angemeldetes Konto */
  oauthRefreshTokenEnc: text('oauth_refresh_token_enc'),
  oauthAccount: text('oauth_account'),
  /** Mails abholen ab diesem Eingang im Postfach */
  fetchFrom: timestamp('fetch_from', { withTimezone: true }).notNull().defaultNow(),
  /** Microsoft Graph: gewählter Ordner (ID), null = Posteingang bzw. Pfad aus Anzeigenamen in imapFolder */
  graphFolderId: text('graph_folder_id'),
  /** Microsoft Graph: Stand des Abrufs (Delta-Abfrage), null = beim nächsten Abruf von vorne */
  graphSync: jsonb('graph_sync').$type<GraphSync>(),
  uidValidity: bigint('uid_validity', { mode: 'number' }),
  lastUid: bigint('last_uid', { mode: 'number' }).notNull().default(0),
  lastPollAt: timestamp('last_poll_at', { withTimezone: true }),
  lastError: text('last_error'),
  /** Seit wann der Abruf ohne Unterbruch fehlschlägt (Hinweis an Admins nach 60 Minuten); null = letzter Abruf ok */
  errorSince: timestamp('error_since', { withTimezone: true }),
  createdAt: createdAt(),
});

export const statuses = pgTable(
  'statuses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: itemType('type').notNull(),
    key: text('key').notNull(),
    label: text('label').notNull(),
    /** Abgeschlossen (Abschlussdatum, Listen offen/abgeschlossen, Board, Portal, Auswertungen) */
    closed: boolean('closed').notNull().default(false),
    /** Zuständig Pflicht: ein Wechsel von Hand in diesen Status braucht einen Zuständigen (seit 04.11.2026) */
    assigneeRequired: boolean('assignee_required').notNull().default(false),
    /** Kleine Karten im Board: gleicher Inhalt, kleinere Schrift und weniger Abstand (seit 20.11.2026) */
    compactCards: boolean('compact_cards').notNull().default(false),
    /** Reihenfolge im Typ: Spalten des Boards und alle Auswahllisten */
    position: integer('position').notNull(),
    /** Farbe aus der Palette (siehe STATUS_COLORS) */
    color: text('color').notNull().default('gray'),
    /** Lage im Ablaufdiagramm; null = automatisch */
    diagramX: doublePrecision('diagram_x'),
    diagramY: doublePrecision('diagram_y'),
    createdAt: createdAt(),
  },
  (t) => [unique('statuses_type_key_uq').on(t.type, t.key)],
);

/** Erlaubte Wechsel von Hand (Ablauf). Gelten nur, wenn der Ablauf des Typs eingeschränkt ist. */
export const statusTransitions = pgTable(
  'status_transitions',
  {
    fromId: uuid('from_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'cascade' }),
    toId: uuid('to_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.fromId, t.toId] })],
);

/**
 * Ziel-Status je Typ: wohin automatische Wechsel führen (Start, nach Antwort, Schliessen, Ablehnen, Wartet).
 * Ein Status kann mehrere Ziele tragen; löschen lässt er sich erst, wenn seine Ziele umgehängt sind.
 */
export const statusTargets = pgTable(
  'status_targets',
  {
    type: itemType('type').notNull(),
    target: statusTarget('target').notNull(),
    statusId: uuid('status_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'restrict' }),
  },
  (t) => [primaryKey({ columns: [t.type, t.target] })],
);

/**
 * Meldewege (wie ein Vorgang gemeldet wurde), in der Verwaltung pflegbar, mit Symbol aus einer festen Auswahl.
 * «key» = mail bzw. portal: setzt Patchwork selbst, lässt sich nicht löschen.
 */
export const channels = pgTable('channels', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: text('key').unique(),
  label: text('label').notNull(),
  icon: text('icon').notNull(),
  position: integer('position').notNull(),
  createdAt: createdAt(),
});

export const items = pgTable(
  'items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Kennung: Präfix und Nummer (PW-123, aus HelpSpot HS-17223), je Präfix ein eigener Nummernkreis */
    prefix: text('prefix').notNull().default('PW'),
    /** Die Sequenz zählt für PW; Vorgänge mit anderem Präfix setzen ihre Nummer selbst */
    number: serial('number').notNull(),
    /** null = liegt im Eingang */
    type: itemType('type'),
    statusId: uuid('status_id').references(() => statuses.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** Bereinigtes HTML der ursprünglichen Mail, falls vorhanden. */
    descriptionHtml: text('description_html'),
    priority: priority('priority').notNull().default('normal'),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => users.id),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id),
    assigneeId: uuid('assignee_id').references(() => users.id, { onDelete: 'set null' }),
    /** Postfach, über das geantwortet wird. */
    mailboxId: uuid('mailbox_id').references(() => mailboxes.id, { onDelete: 'set null' }),
    source: itemSource('source').notNull(),
    /** Meldeweg; null = ohne Angabe (intern erfasst vor der Einführung) */
    channelId: uuid('channel_id').references(() => channels.id, { onDelete: 'restrict' }),
    /** Typ-Vorschlag des Melders aus dem Portal, bis die IT ihn bestätigt */
    suggestedType: itemType('suggested_type'),
    /** Aus einer im Testbetrieb simulierten Mail entstanden */
    simulated: boolean('simulated').notNull().default(false),
    /** Aus einer importierten Mail entstanden (an eine andere Adresse gesendet, im Eingang importiert), sonst null */
    importInfo: jsonb('import_info').$type<ImportInfo>(),
    discarded: boolean('discarded').notNull().default(false),
    /** Fälligkeitsdatum (nur Aufgaben, ohne Uhrzeit); bei Störungen gespeichert, aber ausgeblendet */
    dueDate: date('due_date', { mode: 'string' }),
    /** Fälligkeitsdatum, zu dem die Mail an den Zuständigen schon ging (eine Mail pro Datum) */
    dueNotifiedOn: date('due_notified_on', { mode: 'string' }),
    /** Aus einer wiederkehrenden Aufgabe angelegt (seit 02.11.2026) */
    recurringTaskId: uuid('recurring_task_id').references((): AnyPgColumn => recurringTasks.id, { onDelete: 'set null' }),
    /** Fälligkeit beim Anlegen aus der wiederkehrenden Aufgabe; je Vorlage und Fälligkeit höchstens eine Aufgabe */
    recurringDue: date('recurring_due', { mode: 'string' }),
    boardPosition: doublePrecision('board_position').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    /** Letzter Statuswechsel, gesetzt durch einen Datenbank-Trigger (zeitgesteuerte Regeln) */
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }).notNull().defaultNow(),
    search: tsvector('search').generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('german'::regconfig, coalesce(${items.title}, '')), 'A') || setweight(to_tsvector('german'::regconfig, coalesce(${items.description}, '')), 'B')`,
    ),
  },
  (t) => [
    unique('items_prefix_number_uq').on(t.prefix, t.number),
    index('items_number_idx').on(t.number),
    index('items_type_idx').on(t.type),
    index('items_status_idx').on(t.statusId),
    index('items_assignee_idx').on(t.assigneeId),
    index('items_reporter_idx').on(t.reporterId),
    index('items_search_idx').using('gin', t.search),
    uniqueIndex('items_recurring_due_uq').on(t.recurringTaskId, t.recurringDue),
  ],
);

export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    /** null = System */
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    kind: entryKind('kind').notNull(),
    body: text('body').notNull().default(''),
    bodyHtml: text('body_html'),
    meta: jsonb('meta').$type<Record<string, unknown>>(),
    mailMessageId: text('mail_message_id'),
    // clock_timestamp statt now(): mehrere Einträge derselben Transaktion behalten ihre Reihenfolge
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    /** Eigene interne Notizen lassen sich kurz nach dem Erfassen korrigieren */
    editedAt: timestamp('edited_at', { withTimezone: true }),
    /**
     * Zeit einer internen Notiz von einem Admin angepasst («created_at» ist dann die neue Zeit): ursprüngliche Zeit
     * (bleibt bei weiteren Anpassungen), wann und von wem zuletzt angepasst
     */
    originalCreatedAt: timestamp('original_created_at', { withTimezone: true }),
    timeChangedAt: timestamp('time_changed_at', { withTimezone: true }),
    timeChangedById: uuid('time_changed_by_id').references(() => users.id, { onDelete: 'set null' }),
    /** Admin, der die Antwort oder Notiz im Namen des Autors erfasst hat; null = vom Autor selbst */
    recordedById: uuid('recorded_by_id').references(() => users.id, { onDelete: 'set null' }),
    /** Kennung im System, aus dem der Eintrag übernommen wurde (z.B. «hs:35790» aus HelpSpot), sonst null */
    externalId: text('external_id'),
    search: tsvector('search').generatedAlwaysAs(
      (): SQL => sql`to_tsvector('german'::regconfig, coalesce(${entries.body}, ''))`,
    ),
  },
  (t) => [
    index('entries_item_idx').on(t.itemId, t.createdAt),
    index('entries_search_idx').using('gin', t.search),
    unique('entries_external_id_uq').on(t.externalId),
  ],
);

export const attachments = pgTable(
  'attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    /** null = gehört zur Beschreibung bzw. zur ursprünglichen Mail */
    entryId: uuid('entry_id').references(() => entries.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    storageKey: text('storage_key').notNull(),
    /** Content-ID für eingebettete Bilder in Mails */
    contentId: text('content_id'),
    /** Kennung im System, aus dem der Anhang übernommen wurde (z.B. «hs-doc:9001»), sonst null */
    externalId: text('external_id'),
    createdAt: createdAt(),
  },
  (t) => [
    index('attachments_item_idx').on(t.itemId),
    index('attachments_entry_idx').on(t.entryId),
    unique('attachments_external_id_uq').on(t.externalId),
  ],
);

/**
 * Bilder, die jemand im Editor eingefügt, aber noch nicht gespeichert hat. Im Text stehen sie als «upload:<id>»;
 * beim Speichern werden sie zu eingebetteten Anhängen des Vorgangs. Liegengebliebene löscht die Wartung.
 */
export const uploads = pgTable(
  'uploads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    storageKey: text('storage_key').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('uploads_created_idx').on(t.createdAt)],
);

export const participants = pgTable(
  'participants',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.userId] })],
);

export const mutes = pgTable(
  'mutes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);

/** Message-IDs aller ein- und ausgehenden Mails, für die Zuordnung von Antworten. */
export const mailMessages = pgTable(
  'mail_messages',
  {
    messageId: text('message_id').primaryKey(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    direction: mailDirection('direction').notNull(),
    /** Zugehöriger Timeline-Eintrag, null = ursprüngliche Mail bzw. Benachrichtigung */
    entryId: uuid('entry_id').references(() => entries.id, { onDelete: 'set null' }),
    /** Ablageschlüssel der Originalmail (.eml), nur bei eingehenden Mails */
    storageKey: text('storage_key'),
    createdAt: createdAt(),
  },
  (t) => [index('mail_messages_item_idx').on(t.itemId, t.createdAt)],
);

/**
 * Protokoll aller ausgehenden Mails, vollständig als .eml (so wie sie ohne Testbetrieb versendet worden wären).
 * queued = wird versendet, sent = an alle, partial = im Testbetrieb nur an «deliveredTo» (nur diese im Kopf),
 * held = im Testbetrieb an niemanden, failed = Versand fehlgeschlagen (wird bis zum letzten Versuch wiederholt).
 */
/** waiting: wartet, bis die älteren Mails desselben Postfachs versendet sind (Reihenfolge, Entscheid vom 13.11.2026) */
export const outgoingStatus = pgEnum('outgoing_status', ['queued', 'sent', 'partial', 'held', 'failed', 'waiting']);

export const outgoingMails = pgTable(
  'outgoing_mails',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    messageId: text('message_id').notNull().unique(),
    /** null = Mail ohne Vorgang (Willkommens-Mail) */
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'cascade' }),
    /** Timeline-Eintrag der öffentlichen Antwort, null = Bestätigung oder Benachrichtigung */
    entryId: uuid('entry_id').references(() => entries.id, { onDelete: 'set null' }),
    mailboxId: uuid('mailbox_id').references(() => mailboxes.id, { onDelete: 'set null' }),
    fromAddress: text('from_address').notNull(),
    to: jsonb('to').$type<string[]>().notNull(),
    cc: jsonb('cc').$type<string[]>().notNull(),
    subject: text('subject').notNull(),
    automated: boolean('automated').notNull(),
    /** Vorlage der Mail (z.B. «done», «reply»); null bei älteren automatischen Mails, die sie noch nicht festhielten */
    template: text('template'),
    /** Weiterer Vorgang, in dessen Verlauf die Mail erscheint: beim Duplikat-Hinweis das Duplikat */
    relatedItemId: uuid('related_item_id').references(() => items.id, { onDelete: 'set null' }),
    status: outgoingStatus('status').notNull(),
    /** Empfänger, an die die Mail tatsächlich ging */
    deliveredTo: jsonb('delivered_to').$type<string[]>().notNull().default([]),
    /** Letzter Fehler beim Versand */
    error: text('error'),
    /** Fehlgeschlagene Mail von einem Admin als erledigt markiert (kein Hinweis mehr); «Erneut senden» hebt das auf */
    dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    /** Zustellversuche, ältester zuerst (seit 13.11.2026; ältere Mails haben nur «attempts» und «error») */
    attemptLog: jsonb('attempt_log').$type<MailAttempt[]>().notNull().default([]),
    /** Nächster automatischer Versuch nach einem Fehler (Wiederholungen laut Verwaltung), null = keiner */
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    /** Seit wann die Mail in der Versand-Queue steht (Status «wird versendet»); hängt sie zu lange, reiht der Versand sie neu ein */
    queuedAt: timestamp('queued_at', { withTimezone: true }),
    /** Angaben zur Mail für «Erneut senden» */
    payload: jsonb('payload').$type<Record<string, unknown>>(),
    storageKey: text('storage_key').notNull(),
    createdAt: createdAt(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [
    index('outgoing_mails_created_idx').on(t.createdAt),
    index('outgoing_mails_item_idx').on(t.itemId),
    index('outgoing_mails_related_item_idx').on(t.relatedItemId),
    index('outgoing_mails_status_idx').on(t.status),
  ],
);

/**
 * Protokoll der eingehenden Mails (abgeholt oder im Testbetrieb simuliert), vollständig als .eml, mit dem Ergebnis:
 * created = neuer Vorgang, reply = Antwort, note = interne Notiz (Absender nicht beteiligt), automated = automatische
 * Antwort (z.B. Abwesenheitsnotiz), ignored = nicht verarbeitet, failed = Fehler. Grund bzw. Fehlermeldung in «reason».
 */
export const incomingResult = pgEnum('incoming_result', ['created', 'reply', 'note', 'automated', 'ignored', 'failed']);

export const incomingMails = pgTable(
  'incoming_mails',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Dieselbe Mail erscheint nur einmal, auch wenn sie erneut abgerufen wird */
    messageId: text('message_id').notNull().unique(),
    mailboxId: uuid('mailbox_id').references(() => mailboxes.id, { onDelete: 'set null' }),
    fromAddress: text('from_address').notNull(),
    fromName: text('from_name').notNull().default(''),
    to: jsonb('to').$type<string[]>().notNull(),
    cc: jsonb('cc').$type<string[]>().notNull(),
    subject: text('subject').notNull(),
    /** Datum laut Mail (Kopfzeile «Date») */
    mailDate: timestamp('mail_date', { withTimezone: true }),
    result: incomingResult('result').notNull(),
    reason: text('reason'),
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
    entryId: uuid('entry_id').references(() => entries.id, { onDelete: 'set null' }),
    simulated: boolean('simulated').notNull().default(false),
    simulatedById: uuid('simulated_by_id').references(() => users.id, { onDelete: 'set null' }),
    /** Im Eingang importiert (statt abgerufen) von dieser Person */
    importedById: uuid('imported_by_id').references(() => users.id, { onDelete: 'set null' }),
    attempts: integer('attempts').notNull().default(1),
    storageKey: text('storage_key').notNull(),
    /** Abgerufen bzw. simuliert */
    createdAt: createdAt(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (t) => [index('incoming_mails_created_idx').on(t.createdAt), index('incoming_mails_result_idx').on(t.result)],
);

/** Verknüpfungen zwischen Vorgängen. Bei «relates» ist die Richtung bedeutungslos. */
export const links = pgTable(
  'links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fromId: uuid('from_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    toId: uuid('to_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    kind: linkKind('kind').notNull(),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [unique('links_from_to_kind_uq').on(t.fromId, t.toId, t.kind), index('links_to_idx').on(t.toId)],
);

/** Checklisten einer Aufgabe */
export const checklists = pgTable(
  'checklists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    position: integer('position').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('checklists_item_idx').on(t.itemId)],
);

export const checklistItems = pgTable(
  'checklist_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    checklistId: uuid('checklist_id')
      .notNull()
      .references(() => checklists.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    done: boolean('done').notNull().default(false),
    doneAt: timestamp('done_at', { withTimezone: true }),
    doneById: uuid('done_by_id').references(() => users.id, { onDelete: 'set null' }),
    position: integer('position').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('checklist_items_checklist_idx').on(t.checklistId)],
);

/** Vorlagen für Checklisten (z.B. «Neuer Mitarbeiter»), vom Admin gepflegt */
export const checklistTemplates = pgTable('checklist_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

export const checklistTemplateItems = pgTable(
  'checklist_template_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => checklistTemplates.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [index('checklist_template_items_template_idx').on(t.templateId)],
);

/** Regeln für neue Vorgänge und Antworten (Etappe 3), abgearbeitet nach «position» */
export const rules = pgTable('rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
  position: integer('position').notNull(),
  /** Ereignisse, bei denen die Regel greift (leer bei zeitgesteuerten Regeln) */
  triggers: jsonb('triggers').$type<RuleTrigger[]>().notNull(),
  /** Zeitgesteuert: seit so vielen Tagen in einem dieser Status bzw. im Wartet-Status (sonst null) */
  schedule: jsonb('schedule').$type<RuleSchedule>(),
  /** Bedingungen als Gruppe (UND/ODER) aus Einzelbedingungen und Untergruppen */
  conditions: jsonb('conditions').$type<RuleGroup>().notNull(),
  actions: jsonb('actions').$type<RuleActions>().notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Ausführungen zeitgesteuerter Regeln: höchstens einmal pro Vorgang und Aufenthalt in einem Status */
export const ruleRuns = pgTable(
  'rule_runs',
  {
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    /** Statuswechsel des Vorgangs, auf den sich die Ausführung bezieht */
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.ruleId, t.itemId, t.statusChangedAt] })],
);

/** Textbausteine für Antworten und Notizen */
export const snippets = pgTable('snippets', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Markdown mit Platzhaltern wie {{Melder Vorname}} */
  body: text('body').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Checkliste einer wiederkehrenden Aufgabe: Titel und Punkte */
export interface RecurringChecklist {
  title: string;
  items: string[];
}

/**
 * Wiederkehrende Aufgaben (seit 02.11.2026): Vorlagen, aus denen Patchwork nach ihrem Rhythmus Aufgaben anlegt (siehe
 * recurring/recurrence.ts). Melder der Aufgaben ist, wer die Vorlage angelegt hat.
 */
export const recurringTasks = pgTable('recurring_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Titel der Aufgaben, mit Platzhaltern für die Fälligkeit wie {{Monat}} */
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  priority: priority('priority').notNull().default('normal'),
  /** Status der neuen Aufgaben; null = Start-Status der Aufgaben */
  statusId: uuid('status_id').references(() => statuses.id, { onDelete: 'set null' }),
  assigneeId: uuid('assignee_id').references(() => users.id, { onDelete: 'set null' }),
  channelId: uuid('channel_id').references(() => channels.id, { onDelete: 'set null' }),
  checklists: jsonb('checklists').$type<RecurringChecklist[]>().notNull().default([]),
  schedule: jsonb('schedule').$type<Recurrence>().notNull(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }),
  weekend: text('weekend').$type<WeekendRule>().notNull().default('keep'),
  /** So viele Tage vor der Fälligkeit anlegen */
  leadDays: integer('lead_days').notNull().default(0),
  active: boolean('active').notNull().default(true),
  /** Nächster Termin laut Rhythmus, dessen Aufgabe noch fehlt; null = keiner mehr (Enddatum erreicht) */
  nextOn: date('next_on', { mode: 'string' }),
  creatorId: uuid('creator_id')
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type RecurringTask = typeof recurringTasks.$inferSelect;
/**
 * Aus HelpSpot übernommene Tickets (Import, Entscheid vom 29.10.2026): Rohdaten der API unverändert, damit sich nach
 * dem Abschalten von HelpSpot noch etwas nachtragen lässt, und der zugehörige Vorgang (HS-<Nummer>).
 */
export const helpspotTickets = pgTable(
  'helpspot_tickets',
  {
    number: integer('number').primaryKey(),
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
    /** Antwort von private.request.get */
    raw: jsonb('raw').$type<Record<string, unknown>>().notNull(),
    /** Status in HelpSpot (Anzeige im Vorgang) */
    status: text('status').notNull().default(''),
    /** Melder laut HelpSpot, z.B. ohne E-Mail-Adresse nur mit Namen */
    reporterName: text('reporter_name').notNull().default(''),
    /** Message-ID der ersten Mail, um Kopien aus der Parallelphase zu erkennen */
    messageId: text('message_id'),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('helpspot_tickets_item_idx').on(t.itemId), index('helpspot_tickets_message_idx').on(t.messageId)],
);

/** Läufe des Imports aus HelpSpot, für Fortschritt und Verlauf auf der Seite «HelpSpot-Import» */
export const helpspotImportRuns = pgTable('helpspot_import_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  startedById: uuid('started_by_id').references(() => users.id, { onDelete: 'set null' }),
  /** running, done oder failed */
  status: text('status').notNull().default('running'),
  /** Tickets, die sich seit diesem Zeitpunkt geändert haben; null = alle */
  since: timestamp('since', { withTimezone: true }),
  /** Auch offene Tickets übernehmen (am Stichtag), sonst nur geschlossene (Entscheid vom 30.10.2026) */
  includeOpen: boolean('include_open').notNull().default(false),
  total: integer('total').notNull().default(0),
  processed: integer('processed').notNull().default(0),
  created: integer('created').notNull().default(0),
  updated: integer('updated').notNull().default(0),
  skipped: integer('skipped').notNull().default(0),
  /** Offene Tickets, die ein Lauf nur mit geschlossenen ausgelassen hat */
  skippedOpen: integer('skipped_open').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  /** Fehler einzelner Tickets (alle; der nächste Lauf versucht sie noch einmal) */
  errors: jsonb('errors').$type<{ number: number; message: string }[]>().notNull().default([]),
  /** Fehler, der den ganzen Lauf abgebrochen hat */
  error: text('error'),
});

/** Bereich eines Eintrags im Aktionsprotokoll: Vorgänge, Portal, Verwaltung, Anmeldung und Konto */
export const auditArea = pgEnum('audit_area', ['items', 'portal', 'admin', 'account', 'plans']);

/**
 * Aktionsprotokoll (seit 03.11.2026, nur Admins): jede Änderung durch eine Person, dazu An- und Abmeldungen. Ohne
 * Systemaktionen (Regeln, Mailabruf). Einträge älter als sechs Monate löscht die nächtliche Wartung.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    /** null bei fehlgeschlagener Anmeldung ohne Konto */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Name zur Zeit der Aktion; bei fehlgeschlagener Anmeldung der eingegebene Benutzername */
    userName: text('user_name').notNull(),
    /** «Als dieser Benutzer arbeiten»: der Admin dahinter */
    impersonatorId: uuid('impersonator_id').references(() => users.id, { onDelete: 'set null' }),
    impersonatorName: text('impersonator_name'),
    area: auditArea('area').notNull(),
    /** Aktion als Text, z.B. «Status geändert» */
    action: text('action').notNull(),
    /** Betroffenes Objekt als Text zur Zeit der Aktion, z.B. «PW-123 «Drucker druckt nicht»» oder «Anna Muster» */
    target: text('target').notNull().default(''),
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('audit_log_created_idx').on(t.createdAt),
    index('audit_log_user_idx').on(t.userId),
    index('audit_log_item_idx').on(t.itemId),
  ],
);

export type Item = typeof items.$inferSelect;

/** Angaben zu einer importierten Mail (Entscheid vom 10.11.2026), am Vorgang bzw. im Eintrag einer Antwort */
export interface ImportInfo {
  /** Wer importiert hat */
  byId: string;
  by: string;
  /** Sendedatum laut Mail (ISO), null = unbekannt */
  sentAt: string | null;
  /** Ursprüngliche Empfänger (An) */
  to: string[];
}
export type AuditArea = (typeof auditArea.enumValues)[number];
export type Status = typeof statuses.$inferSelect;
export type Channel = typeof channels.$inferSelect;
export type Entry = typeof entries.$inferSelect;
export type Mailbox = typeof mailboxes.$inferSelect;

/** Mails eines Abrufs nach Ergebnis der Verarbeitung */
export interface PollMailCounts {
  /** neuer Vorgang */
  created: number;
  /** in einen bestehenden Vorgang (Antwort, Notiz, automatische Antwort) */
  appended: number;
  ignored: number;
  /** schon in Patchwork (gleiche Message-ID) */
  duplicate: number;
  /** Verarbeitung fehlgeschlagen */
  failed: number;
}

/**
 * Abrufprotokoll je Postfach (Entscheid vom 13.11.2026), 14 Tage aufbewahrt. Aufeinanderfolgende automatische Abrufe
 * ohne Mails stehen zusammengefasst in einer Zeile («polls» > 1), wenn sie ohne Fehler waren oder denselben hatten.
 */
export const mailboxPolls = pgTable(
  'mailbox_polls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mailboxId: uuid('mailbox_id')
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    /** Beginn des (ersten) Abrufs */
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    /** Ende des (letzten) Abrufs */
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    /** Anzahl zusammengefasster Abrufe, 1 = einzeln */
    polls: integer('polls').notNull().default(1),
    /** Dauer in Millisekunden, bei zusammengefassten die längste */
    durationMs: integer('duration_ms').notNull(),
    mails: jsonb('mails').$type<PollMailCounts>().notNull(),
    /** Fehler beim Abruf oder bei einer Mail; null = ok */
    error: text('error'),
    /** «Jetzt abrufen» von …; null = automatisch */
    triggeredBy: text('triggered_by'),
  },
  (t) => [index('mailbox_polls_mailbox_idx').on(t.mailboxId, t.startedAt), index('mailbox_polls_ended_idx').on(t.endedAt)],
);
export type MailboxPollRow = typeof mailboxPolls.$inferSelect;
export type OutgoingMailRow = typeof outgoingMails.$inferSelect;

/** Ein Zustellversuch einer ausgehenden Mail (Entscheid vom 13.11.2026) */
export interface MailAttempt {
  /** Zeitpunkt (ISO) */
  at: string;
  /** Versendet, teilweise (Testbetrieb), zurückgehalten (Testbetrieb) oder Fehler */
  result: 'sent' | 'partial' | 'held' | 'failed';
  error: string | null;
  /** An diese Empfänger ging die Mail bei diesem Versuch */
  deliveredTo: string[];
  /** Absenderadresse (Postfach) bei diesem Versuch */
  mailbox: string;
  /** Fehler: dauerhaft (Server lehnt genau diese Mail ab, keine Wiederholung); fehlt bei vorübergehenden und älteren */
  permanent?: boolean;
  /** «Erneut senden» von dieser Person; null = automatisch (erster Versuch oder Wiederholung) */
  by: string | null;
}
export type IncomingMailRow = typeof incomingMails.$inferSelect;
export type IncomingResult = (typeof incomingResult.enumValues)[number];
export type Attachment = typeof attachments.$inferSelect;
export type HelpSpotTicketRow = typeof helpspotTickets.$inferSelect;
export type HelpSpotImportRun = typeof helpspotImportRuns.$inferSelect;
export type Rule = typeof rules.$inferSelect;
export type Snippet = typeof snippets.$inferSelect;
export type UserRole = (typeof userRole.enumValues)[number];
export type ItemType = (typeof itemType.enumValues)[number];
export type StatusTargetKind = (typeof statusTarget.enumValues)[number];
export type Priority = (typeof priority.enumValues)[number];

/**
 * Pläne (Entscheid vom 20.11.2026): Standort → Gebäude → Stockwerk → Raum, massstabsgetreu in Metern (Ursprung oben
 * links, y nach unten). Ein Stockwerk hat optional einen Plan als Bild im Hintergrund (aus einem Bild oder einer
 * PDF-Seite), dessen Massstab man über eine bekannte Strecke setzt.
 */
export const planSites = pgTable('plan_sites', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

export const planBuildings = pgTable(
  'plan_buildings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => planSites.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('plan_buildings_site_idx').on(t.siteId)],
);

export const planFloors = pgTable(
  'plan_floors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    buildingId: uuid('building_id')
      .notNull()
      .references(() => planBuildings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Reihenfolge im Gebäude: 0 = oberstes Stockwerk */
    position: integer('position').notNull().default(0),
    /** Plan im Hintergrund: Bild in der Ablage, Grösse in Bildpunkten */
    planStorageKey: text('plan_storage_key'),
    planContentType: text('plan_content_type'),
    planWidthPx: integer('plan_width_px'),
    planHeightPx: integer('plan_height_px'),
    /** Massstab des Plans (Meter pro Bildpunkt) und Lage seiner linken oberen Ecke in Metern */
    planMetersPerPx: doublePrecision('plan_meters_per_px'),
    planX: doublePrecision('plan_x').notNull().default(0),
    planY: doublePrecision('plan_y').notNull().default(0),
    /** Massstab über eine bekannte Strecke gesetzt */
    planCalibrated: boolean('plan_calibrated').notNull().default(false),
    /** Umriss des Stockwerks (Ecken in Metern); Pflicht, sobald etwas im Stockwerk ist, umschliesst alles */
    outline: jsonb('outline').$type<[number, number][]>(),
    /** Bauteile: Wände (Linienzüge mit Dicke), Säulen, Türen und Fenster (in einer Wand) */
    walls: jsonb('walls').$type<PlanWall[]>().notNull().default([]),
    pillars: jsonb('pillars').$type<PlanPillar[]>().notNull().default([]),
    openings: jsonb('openings').$type<PlanOpening[]>().notNull().default([]),
    /** Sichtbare Ebenen (Plan, Flächen, Bauteile, Beschriftungen), gespeichert für alle */
    layers: jsonb('layers').$type<PlanLayers>().notNull().default({ plan: true, areas: true, structure: true, labels: true }),
    createdAt: createdAt(),
    /** Letztes Speichern des Inhalts (Umriss, Flächen, Bauteile, Beschriftungen, Plan); erkennt gleichzeitiges Bearbeiten */
    contentUpdatedAt: timestamp('content_updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('plan_floors_building_idx').on(t.buildingId)],
);

/** Flächen eines Stockwerks: Räume, Gänge, Treppenhäuser usw. (Art in plan-shapes.ts) */
export const planAreas = pgTable(
  'plan_areas',
  {
    id: uuid('id').primaryKey(),
    floorId: uuid('floor_id')
      .notNull()
      .references(() => planFloors.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('room'),
    /** Pflicht bei Räumen, sonst freiwillig (null = ohne Namen) */
    name: text('name'),
    description: text('description').notNull().default(''),
    /** Ecken in Metern, im Uhrzeigersinn oder dagegen */
    points: jsonb('points').$type<[number, number][]>().notNull(),
  },
  (t) => [
    index('plan_areas_floor_idx').on(t.floorId),
    // Ein Name je Stockwerk, Gross-/Kleinschreibung egal (Flächen ohne Namen zählen nicht)
    uniqueIndex('plan_areas_floor_name_uq').on(t.floorId, sql`lower(${t.name})`),
  ],
);

/**
 * Technische Angaben eines Racks, gleich bei Rack und Modell (Entscheide vom 08.12.2026): Montage, Höheneinheiten,
 * Nummerierung, Masse in mm, Eigen- und Maximalgewicht in kg, Luftstrom und die vier Seiten. Je Aufruf neue Spalten,
 * damit beide Tabellen eigene haben.
 */
const rackSpecColumns = () => ({
  /** Montage: am Boden («floor») oder an der Wand («wall») */
  mounting: text('mounting').notNull().default('floor'),
  units: integer('units').notNull().default(42),
  /** Höheneinheit 1 unten («bottom») oder oben («top») */
  numbering: text('numbering').notNull().default('bottom'),
  outerWidth: integer('outer_width').notNull(),
  outerDepth: integer('outer_depth').notNull(),
  outerHeight: integer('outer_height').notNull(),
  innerWidth: integer('inner_width'),
  innerDepth: integer('inner_depth'),
  innerHeight: integer('inner_height'),
  /** Eigengewicht */
  weight: doublePrecision('weight'),
  maxWeight: doublePrecision('max_weight'),
  airflow: text('airflow').notNull().default('frontToBack'),
  /** Seiten vorne, hinten, links und rechts: open, wall, single (mit Anschlag left/right) oder double */
  frontSide: text('front_side').notNull().default('single'),
  frontHinge: text('front_hinge').notNull().default('right'),
  backSide: text('back_side').notNull().default('single'),
  backHinge: text('back_hinge').notNull().default('right'),
  leftSide: text('left_side').notNull().default('wall'),
  leftHinge: text('left_hinge').notNull().default('right'),
  rightSide: text('right_side').notNull().default('wall'),
  rightHinge: text('right_hinge').notNull().default('right'),
});

/** Hersteller (Entscheid vom 08.12.2026): allgemein, heute für Modelle von Racks, später auch für andere Geräte */
export const manufacturers = pgTable(
  'manufacturers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    website: text('website').notNull().default(''),
    note: text('note').notNull().default(''),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('manufacturers_name_uq').on(sql`lower(${t.name})`)],
);

/** Modelle von Racks (Entscheid vom 08.12.2026): Hersteller, Bezeichnung und alle technischen Angaben eines Racks */
export const rackModels = pgTable(
  'rack_models',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    manufacturerId: uuid('manufacturer_id')
      .notNull()
      .references(() => manufacturers.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    articleNumber: text('article_number').notNull().default(''),
    ...rackSpecColumns(),
    createdAt: createdAt(),
  },
  (t) => [
    index('rack_models_manufacturer_idx').on(t.manufacturerId),
    // Eine Bezeichnung je Hersteller, Gross-/Kleinschreibung egal
    uniqueIndex('rack_models_manufacturer_name_uq').on(t.manufacturerId, sql`lower(${t.name})`),
  ],
);

/** Racks eines Stockwerks (Entscheid vom 04.12.2026): Lage im Plan und Angaben; Masse in mm, Gewichte in kg */
export const planRacks = pgTable(
  'plan_racks',
  {
    id: uuid('id').primaryKey(),
    floorId: uuid('floor_id')
      .notNull()
      .references(() => planFloors.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** Modell (Entscheid vom 08.12.2026): Mit Modell sind die technischen Angaben eine Kopie des Modells */
    modelId: uuid('model_id').references(() => rackModels.id, { onDelete: 'restrict' }),
    ...rackSpecColumns(),
    /** Mitte in Metern und Drehung in Grad (Vorderseite vor dem Drehen unten); ohne Lage «noch zu platzieren» */
    x: doublePrecision('x'),
    y: doublePrecision('y'),
    rotation: doublePrecision('rotation').notNull().default(0),
  },
  (t) => [
    index('plan_racks_floor_idx').on(t.floorId),
    index('plan_racks_model_idx').on(t.modelId),
    // Ein Name je Stockwerk, Gross-/Kleinschreibung egal
    uniqueIndex('plan_racks_floor_name_uq').on(t.floorId, sql`lower(${t.name})`),
  ],
);

export const planLabels = pgTable(
  'plan_labels',
  {
    id: uuid('id').primaryKey(),
    floorId: uuid('floor_id')
      .notNull()
      .references(() => planFloors.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    x: doublePrecision('x').notNull(),
    y: doublePrecision('y').notNull(),
  },
  (t) => [index('plan_labels_floor_idx').on(t.floorId)],
);
export type PlanFloorRow = typeof planFloors.$inferSelect;
