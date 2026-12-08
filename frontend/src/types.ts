export type Role = 'admin' | 'it' | 'standard';
export type ItemType = 'incident' | 'task';
/** Bereiche der Oberfläche (Bereiche je Rolle): Eingang (ohne Typ), Störungen, Aufgaben */
/** Bereiche je Rolle: Vorgänge (Eingang, Störungen, Aufgaben) und seit 20.11.2026 «Pläne» */
export type Area = 'inbox' | ItemType | 'plans';
/** Rechte je Rolle (Verwaltung → Rechte, Entscheid vom 20.11.2026) */
export type Permission = 'inbox' | 'incident' | 'task' | 'plansView' | 'plansEdit' | 'reports' | 'admin';
export type Priority = 'high' | 'normal' | 'low';
export type View =
  | 'inbox'
  | 'incidents'
  | 'incidents-closed'
  | 'incidents-board'
  | 'board'
  | 'tasks'
  | 'tasks-done'
  | 'tasks-rejected'
  | 'search';

/** Einstellungen des Benutzers: offene Störungen/Aufgaben als Board oder Liste, Vorgänge als Seite oder Fenster, Farbschema */
export type ListLayout = 'list' | 'board';
export type OpenMode = 'page' | 'modal';
/** «auto»: wie Windows bzw. der Browser */
export type Theme = 'auto' | 'light' | 'dark';
export interface Preferences {
  layout: { incidents: ListLayout; tasks: ListLayout };
  open: { inbox: OpenMode; incident: OpenMode; task: OpenMode };
  theme: Theme;
}

export interface User {
  id: string;
  name: string;
  /** Vor- und Nachname für Platzhalter in Mails und Textbausteinen */
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
}

/** Treffer der Personensuche: Benutzer aus Patchwork (mit id) oder Konto aus dem Verzeichnis (id null) */
export interface PersonHit {
  id: string | null;
  name: string;
  email: string;
  role: Role | null;
  /** Anmeldename im Verzeichnis (AD) */
  username: string | null;
  source: 'patchwork' | 'directory';
}

/** Gewählte Person; id null = aus dem AD oder neue E-Mail-Adresse, noch nicht in Patchwork */
export interface PersonPick {
  id: string | null;
  name: string;
  email: string;
  role: Role | null;
}

/** Person im AD mit der Rolle aus den AD-Gruppen */
export interface DirectoryPerson {
  dn: string;
  name: string;
  /** Aus givenName/sn, sonst aus dem Namen geschätzt */
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
}

export interface AdminUser extends User {
  authSource: 'local' | 'ldap' | 'oidc';
  /** AD-Konto mit von Hand festgelegter Rolle (gilt auch bei der Anmeldung) */
  roleManual: boolean;
  active: boolean;
  hasPassword: boolean;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
}

/** Testbetrieb: Wer Mails tatsächlich erhält – niemand, nur ausgewählte oder alle */
export type DeliveryScope = 'none' | 'selected' | 'all';

/** Testbetrieb eines Blocks (Verwaltung → Ausgehende Mails) */
export interface DeliveryCircles {
  /** IT-Mitarbeitende (Rolle IT oder Admin) */
  staff: DeliveryScope;
  /** Melder, Beteiligte und alle übrigen Empfänger */
  others: DeliveryScope;
  staffEmails: string[];
  otherEmails: string[];
  /** Abweichend je Auslöser für beide Kreise (mit den ausgewählten Personen des Blocks); fehlt er, gilt der Block */
  triggers: Partial<Record<DeliveryTrigger, DeliveryScope>>;
}

/** Auslöser im Testbetrieb: Mails mit eigener Vorlage (Schlüssel der Vorlage) */
export type DeliveryTrigger =
  | 'confirmation'
  | 'reply'
  | 'replyClosed'
  | 'done'
  | 'rejected'
  | 'duplicateMerged'
  | 'duplicateRedirected'
  | 'waitingReminder'
  | 'waitingClosed'
  | 'assigned'
  | 'inboundReply'
  | 'fixCompleted'
  | 'mentioned'
  | 'newEntry'
  | 'dueReminder'
  | 'welcome';

/** Blöcke des Testbetriebs: «general» für Vorgänge ohne Typ (Eingang) und Mails ohne Vorgang */
export type DeliveryBlock = 'general' | ItemType;

export type MailSettings = Record<DeliveryBlock, DeliveryCircles>;

export type DeliveryScopes = Pick<DeliveryCircles, 'staff' | 'others'>;

export interface PublicInfo {
  appName: string;
  /** Abgeschlossene Spalten der Boards zeigen die letzten so vielen Tage */
  boardClosedDays: number;
  hasLogo: boolean;
  logoVersion: string | null;
  setupRequired: boolean;
  /** Testbetrieb: Patchwork versendet nicht alle Mails */
  testMode: boolean;
  /** Testbetrieb: Empfängerkreise der öffentlichen Antwort je Block (Block oder abweichend beim Auslöser) */
  delivery: Record<DeliveryBlock, DeliveryScopes>;
  /** Ablauf des HTTPS-Zertifikats, null ohne HTTPS */
  certificateExpiresAt: string | null;
}

/** Farben zur Auswahl für Status (siehe status-colors.ts) */
export type StatusColor = 'gray' | 'blue' | 'teal' | 'green' | 'yellow' | 'orange' | 'red' | 'pink' | 'purple' | 'brown';

export interface Status {
  id: string;
  type: ItemType;
  key: string;
  label: string;
  /** Abgeschlossen (Listen offen/abgeschlossen, Board, Portal, Auswertungen) */
  closed: boolean;
  /** Zuständig Pflicht: ein Wechsel von Hand in diesen Status braucht einen Zuständigen (seit 04.11.2026) */
  assigneeRequired: boolean;
  /** Kleine Karten im Board (Entscheid vom 20.11.2026) */
  compactCards: boolean;
  /** Reihenfolge im Typ: Spalten des Boards und alle Auswahllisten */
  position: number;
  color: StatusColor;
  /** Lage im Ablaufdiagramm; null = automatisch */
  diagramX: number | null;
  diagramY: number | null;
}

/** Ablauf: pro Typ eingeschränkt (nur festgelegte Wechsel von Hand) oder frei */
export interface StatusFlow {
  restrict: Record<ItemType, boolean>;
  transitions: { fromId: string; toId: string }[];
}

/**
 * Ziel-Status je Typ (automatische Wechsel): start «Neuer Vorgang erhält», reply «Antwort des Melders führt in»,
 * close «Automatisch schliessen in», reject «Ablehnen führt in» (freiwillig), waiting «Wartet auf den Melder» (freiwillig)
 */
export type StatusTarget = 'start' | 'reply' | 'close' | 'reject' | 'waiting';
export type StatusTargets = Partial<Record<StatusTarget, string>>;
export type StatusTargetsByType = Record<ItemType, StatusTargets>;

/** Symbole für Meldewege (siehe ChannelIcon.vue) */
export type ChannelIcon = 'mail' | 'portal' | 'phone' | 'mobile' | 'person' | 'chat' | 'video' | 'letter' | 'alert' | 'other';

/** Meldeweg eines Vorgangs; «key» mail bzw. portal setzt Patchwork selbst */
export interface Channel {
  id: string;
  key: 'mail' | 'portal' | null;
  label: string;
  icon: ChannelIcon;
  position: number;
}

export interface StatusRef {
  id: string;
  label: string;
  closed: boolean;
  color: StatusColor;
}

export interface ItemSummary {
  id: string;
  /** Kennung: Präfix und Nummer (PW-123, aus HelpSpot HS-17223) */
  prefix: string;
  number: number;
  type: ItemType | null;
  title: string;
  priority: Priority;
  source: 'mail' | 'portal' | 'internal';
  /** Meldeweg (siehe session.channelById), null = ohne Angabe */
  channelId: string | null;
  discarded: boolean;
  boardPosition: number;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  status: StatusRef | null;
  reporter: User;
  assignee: Pick<User, 'id' | 'name' | 'firstName' | 'lastName'> | null;
  /** Typ-Vorschlag des Melders aus dem Portal */
  suggestedType: ItemType | null;
  /** Fälligkeitsdatum JJJJ-MM-TT (nur Aufgaben) */
  dueDate: string | null;
  /** Anfang der Beschreibung (Markdown), null = keine Beschreibung */
  descriptionPreview: string | null;
  /** Öffentliche Antworten und interne Notizen, ohne automatische */
  commentCount: number;
  /** Fortschritt der Checklisten (nur Aufgaben mit Checklisten) */
  checklist: { done: number; total: number } | null;
}

/** Meldeweg, der beim internen Erfassen je Typ vorbelegt ist (Id), null = keiner */
export interface ChannelDefaults {
  incident: string | null;
  task: string | null;
}

export type LinkRole = 'relates' | 'fixes' | 'fixedBy' | 'duplicateOf' | 'hasDuplicate';

export interface ItemLink {
  id: string;
  role: LinkRole;
  createdAt: string;
  other: {
    id: string;
    prefix: string;
    number: number;
    title: string;
    type: ItemType | null;
    status: { label: string; closed: boolean; color: StatusColor } | null;
    /** Ausserhalb der eigenen Bereiche (Bereiche je Rolle): nur die Nummer, ohne Titel und Link */
    hidden: boolean;
  };
}

/** Vorschlag zum Zusammenführen: offener Vorgang desselben Melders */
export interface MergeCandidate {
  id: string;
  prefix: string;
  number: number;
  title: string;
  type: ItemType | null;
  createdAt: string;
  status: { label: string; closed: boolean; color: StatusColor } | null;
}

export interface ChecklistEntry {
  id: string;
  text: string;
  done: boolean;
  doneAt: string | null;
  doneBy: string | null;
}

export interface Checklist {
  id: string;
  title: string;
  items: ChecklistEntry[];
}

export interface ChecklistTemplate {
  id: string;
  name: string;
  items: string[];
}

/** Rhythmus einer wiederkehrenden Aufgabe; Wochentage 1 = Montag … 7 = Sonntag, Tag bzw. Woche −1 = letzte(r) */
export type Recurrence =
  | { kind: 'daily'; interval: number }
  | { kind: 'weekly'; interval: number; weekdays: number[] }
  | { kind: 'monthlyDay'; interval: number; day: number }
  | { kind: 'monthlyWeekday'; interval: number; nth: number; weekday: number }
  | { kind: 'yearly'; interval: number; month: number; day: number };

export type WeekendRule = 'keep' | 'monday' | 'friday';

/** Termin einer wiederkehrenden Aufgabe: laut Rhythmus, Fälligkeit (vom Wochenende verschoben), Tag des Anlegens */
export interface RecurringOccurrence {
  on: string;
  due: string;
  createOn: string;
  title: string;
}

export interface RecurringTaskFields {
  title: string;
  description: string;
  priority: Priority;
  statusId: string | null;
  assigneeId: string | null;
  channelId: string | null;
  checklists: { title: string; items: string[] }[];
  schedule: Recurrence;
  startDate: string;
  endDate: string | null;
  weekend: WeekendRule;
  leadDays: number;
  active: boolean;
}

export interface RecurringTask extends RecurringTaskFields {
  id: string;
  creator: { id: string; name: string };
  /** Nächster Termin, dessen Aufgabe noch fehlt; null = keiner mehr */
  next: RecurringOccurrence | null;
  /** Zuletzt angelegte Aufgaben, neueste zuerst */
  recent: { prefix: string; number: number; title: string; dueDate: string | null; status: StatusRef | null }[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Status, wie ihn der Melder im Portal sieht: interner Name mit Farbe, im Eingang «Eingegangen». «waiting»: Status
 * «Wartet auf den Melder» seines Typs (hervorgehoben).
 */
export interface PortalStatus {
  label: string;
  color: StatusColor;
  closed: boolean;
  waiting: boolean;
}

export interface PortalItemSummary {
  prefix: string;
  number: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  status: PortalStatus;
  /** Nur in der Ansicht «Beteiligt»: wer gemeldet hat */
  reporter?: string | null;
}

export interface PortalItemDetail {
  prefix: string;
  number: number;
  title: string;
  /** Vorgang wurde als Duplikat geschlossen; «accessible»: Original ist im Portal sichtbar (Melder oder Beteiligter) */
  duplicateOf: { prefix: string; number: number; title: string; accessible: boolean } | null;
  /** Beteiligt statt Melder */
  participating: boolean;
  reporter: string | null;
  participants: { name: string; own: boolean }[];
  description: string;
  descriptionHtml: string | null;
  /** Im Testbetrieb aus einer simulierten Mail entstanden */
  simulated: boolean;
  createdAt: string;
  closedAt: string | null;
  status: PortalStatus;
  attachments: Attachment[];
  entries: {
    id: string;
    kind: 'reply' | 'rejected';
    /** «Du», der Name des Bearbeiters oder null (Ablehnung, ohne Person: «IT») */
    author: string | null;
    own: boolean;
    simulated: boolean;
    body: string;
    bodyHtml: string | null;
    createdAt: string;
    attachments: Attachment[];
  }[];
}

export interface Attachment {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  inline: boolean;
}

export interface Entry {
  id: string;
  kind: 'reply' | 'note' | 'status' | 'type' | 'change';
  body: string;
  bodyHtml: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  /** Eigene interne Notizen lassen sich kurz nach dem Erfassen bearbeiten */
  editedAt: string | null;
  /** Zeit einer internen Notiz von einem Admin angepasst: ursprüngliche Zeit, wann und von wem */
  timeChange: { originalAt: string; at: string; by: string | null } | null;
  author: User | null;
  /** Ein Admin hat den Eintrag im Namen des Autors erfasst: Name und Id des Admins, sonst null */
  recordedBy: string | null;
  recordedById: string | null;
  originalMessageId: string | null;
  /** Versand einer öffentlichen Antwort, nur bei Abweichungen (sonst null = normal versendet) */
  delivery: {
    status: Exclude<OutgoingStatus, 'sent'>;
    deliveredTo: string[];
    withheld: string[];
    error: string | null;
  } | null;
  /** Die versendete Mail einer öffentlichen Antwort (null = keine Mail, z.B. ohne Empfänger) */
  mailId: string | null;
  attachments: Attachment[];
}

export interface MailRecipient {
  email: string;
  /** Name des Benutzers, null = Adresse ohne Benutzer */
  name: string | null;
}

/** Automatische Mail an Melder und Beteiligte im Verlauf eines Vorgangs */
export interface ItemMail {
  id: string;
  template: string;
  /** Art der Mail, z.B. «Erledigt» */
  label: string;
  createdAt: string;
  status: OutgoingStatus;
  to: MailRecipient[];
  cc: MailRecipient[];
  /** An diese Adressen ging die Mail tatsächlich (Testbetrieb) */
  deliveredTo: string[];
  error: string | null;
}

/** Von Patchwork zu einem Vorgang versendete Mail zum Anschauen */
export interface SentMail {
  id: string;
  /** Art der Mail, z.B. «Erledigt» oder «Öffentliche Antwort» */
  label: string;
  createdAt: string;
  sentAt: string | null;
  status: OutgoingStatus;
  fromAddress: string;
  to: string[];
  cc: string[];
  deliveredTo: string[];
  subject: string;
  error: string | null;
  attempts: number;
  /** Zustellversuche, ältester zuerst (seit 13.11.2026) */
  attemptLog: MailAttempt[];
  /** Nächster automatischer Versuch nach einem Fehler */
  nextAttemptAt: string | null;
  /** Status «wartet»: die ältere Mail des Postfachs, auf die sie wartet */
  waitingFor: WaitingFor | null;
  text: string;
  html: string | null;
  attachments: { index: number; filename: string; contentType: string; size: number }[];
}

/** Ältere Mail desselben Postfachs, auf die eine wartende Mail wartet (Reihenfolge beim Versand) */
export interface WaitingFor {
  id: string;
  subject: string;
  createdAt: string;
}

/** Mails eines Abrufs nach Ergebnis der Verarbeitung */
export interface PollMailCounts {
  created: number;
  appended: number;
  ignored: number;
  duplicate: number;
  failed: number;
}

/** Zeile im Abrufprotokoll eines Postfachs; «polls» > 1: zusammengefasste Abrufe ohne neue Mails */
export interface MailboxPoll {
  id: string;
  startedAt: string;
  endedAt: string;
  polls: number;
  durationMs: number;
  mails: PollMailCounts;
  error: string | null;
  /** «Jetzt abrufen» von …; null = automatisch */
  triggeredBy: string | null;
}

export interface MailboxPollPage {
  entries: MailboxPoll[];
  more: boolean;
}

/** Ein Zustellversuch einer ausgehenden Mail */
export interface MailAttempt {
  at: string;
  result: 'sent' | 'partial' | 'held' | 'failed';
  error: string | null;
  deliveredTo: string[];
  /** Absenderadresse (Postfach) */
  mailbox: string;
  /** «Erneut senden» von dieser Person; null = automatisch */
  by: string | null;
  /** Fehler: dauerhaft (Server lehnt genau diese Mail ab), keine Wiederholung */
  permanent?: boolean;
}

/** Wiederholungen beim Versand (Verwaltung → Ausgehende Mails) */
export interface MailRetrySettings {
  retries: number;
  firstDelayMinutes: number;
  doubling: boolean;
  maxDelayMinutes: number;
}

export interface ItemDetail {
  id: string;
  prefix: string;
  number: number;
  type: ItemType | null;
  title: string;
  description: string;
  descriptionHtml: string | null;
  priority: Priority;
  /** Fälligkeitsdatum JJJJ-MM-TT (nur Aufgaben) */
  dueDate: string | null;
  /** Aus einer wiederkehrenden Aufgabe angelegt, solange es sie gibt */
  recurring: { id: string; title: string } | null;
  source: 'mail' | 'portal' | 'internal';
  /** Meldeweg, null = ohne Angabe */
  channel: { id: string; label: string; icon: ChannelIcon } | null;
  suggestedType: ItemType | null;
  /** Im Testbetrieb aus einer simulierten Mail entstanden */
  simulated: boolean;
  /** Aus einer importierten Mail entstanden (ging an eine andere Adresse), sonst null */
  importInfo: ImportInfo | null;
  discarded: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  status: StatusRef | null;
  reporter: User;
  creator: User;
  links: ItemLink[];
  checklists: Checklist[];
  assignee: User | null;
  mailbox: { id: string; name: string; address: string } | null;
  /** Aus HelpSpot übernommen (HS-…): Status und Melder laut HelpSpot, sonst null */
  helpspot: { status: string; reporterName: string } | null;
  muted: boolean;
  originalMessageId: string | null;
  participants: User[];
  attachments: Attachment[];
  entries: Entry[];
  /** Automatische Mails an Melder und Beteiligte, älteste zuerst */
  mails: ItemMail[];
}

/** Hinweise bei Störungen für Admins (Balken oben) */
export interface SystemAlerts {
  /** Aktive Postfächer mit ausgeschaltetem Mail-Abruf (ihre Störungen fehlen dann) */
  mailFetchOff: { id: string; name: string }[];
  /** Postfächer, deren Abruf seit mindestens 60 Minuten fehlschlägt */
  mailboxes: { id: string; name: string; error: string; since: string }[];
  /** Fehlgeschlagene ausgehende Mails, weder erneut gesendet noch als erledigt markiert */
  failedMails: number;
  /** Weniger als 10 % frei auf dem Datenträger der Ablage, sonst null */
  disk: { freePercent: number; freeBytes: number; totalBytes: number } | null;
}

export interface Counts {
  inbox: number;
  incidents: number;
  tasks: number;
  /** Offene Vorgänge je Status (ID → Anzahl, nur Status mit Vorgängen), für die Zähler je Status im Menü */
  byStatus: Record<string, number>;
}

export interface MailboxOption {
  id: string;
  name: string;
  address: string;
  isDefault: boolean;
}

export interface Mailbox {
  id: string;
  name: string;
  address: string;
  active: boolean;
  isDefault: boolean;
  /** Mails abrufen; aus = kein Abruf, der Versand läuft weiter */
  fetchEnabled: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapFolder: string;
  /** Microsoft Graph: ID des gewählten Ordners, null = Posteingang */
  graphFolderId: string | null;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: 'tls' | 'starttls' | 'none';
  /** microsoft = Anmeldung mit einem Microsoft-Konto, oauth2 = App-Zugriff (Client Credentials) */
  authType: 'password' | 'oauth2' | 'microsoft';
  username: string;
  oauthTokenUrl: string | null;
  oauthClientId: string | null;
  oauthScope: string | null;
  /** Mit Microsoft angemeldetes Konto */
  oauthAccount: string | null;
  microsoftConnected: boolean;
  hasPassword: boolean;
  hasClientSecret: boolean;
  /** Mails abholen ab diesem Eingang */
  fetchFrom: string;
  lastUid: number;
  lastPollAt: string | null;
  lastError: string | null;
}

/** E-Mail-Vorlage (Verwaltung → E-Mail-Vorlagen) */
export interface MailTemplate {
  key: string;
  /** An Melder und Beteiligte oder an IT-Mitarbeitende */
  group: 'reporter' | 'staff';
  label: string;
  description: string;
  /** Fusszeile: einfacher Text ohne Formatierung */
  plain: boolean;
  /** Mail ohne Vorgang (Willkommen): ohne «[PW-123]» im Betreff, ohne Link- und Fusszeile */
  standalone: boolean;
  placeholders: { name: string; description: string; example: string }[];
  defaultSubject: string | null;
  defaultBody: string | null;
  /** null = ohne Betreff (Link-Zeile, Fusszeile) */
  subject: string | null;
  /** null = den Text schreibt der Bearbeiter (öffentliche Antwort) */
  body: string | null;
  /** Vom Standard abweichend gespeichert */
  custom: boolean;
}

/** Angaben zu einem Zertifikat */
export interface CertificateInfo {
  names: string[];
  issuer: string;
  validFrom: string;
  validTo: string;
}

/** HTTPS: Zertifikat und offene Anforderung (Verwaltung → HTTPS) */
export interface TlsStatus {
  active: boolean;
  httpsPort: number;
  publicUrl: string;
  /** http:// leitet auf https:// um */
  redirects: boolean;
  error: string | null;
  certificate: (CertificateInfo & { daysLeft: number }) | null;
  pending: { names: string[]; createdAt: string; csr: string } | null;
  suggestedNames: string[];
}

/** Ordner eines Postfachs zur Auswahl für den Abruf */
export interface MailFolder {
  /** Microsoft Graph: ID des Ordners; IMAP: null */
  id: string | null;
  /** Gespeicherter Pfad (IMAP-Pfad bzw. Anzeigenamen mit «/») */
  path: string;
  /** Ordnernamen von oben nach unten */
  names: string[];
  inbox: boolean;
}

/**
 * Status einer ausgehenden Mail: queued = wird versendet, sent = an alle, partial = im Testbetrieb nur an einen Teil,
 * held = im Testbetrieb an niemanden, failed = Versand fehlgeschlagen
 */
export type OutgoingStatus = 'queued' | 'sent' | 'partial' | 'held' | 'failed' | 'waiting';

/** Ausgehende Mail im Protokoll */
export interface OutgoingMail {
  id: string;
  createdAt: string;
  sentAt: string | null;
  status: OutgoingStatus;
  fromAddress: string;
  to: string[];
  cc: string[];
  /** An diese Empfänger ging die Mail tatsächlich */
  deliveredTo: string[];
  subject: string;
  automated: boolean;
  error: string | null;
  attempts: number;
  /** Zustellversuche, ältester zuerst (seit 13.11.2026) */
  attemptLog: MailAttempt[];
  /** Nächster automatischer Versuch nach einem Fehler */
  nextAttemptAt: string | null;
  /** Öffentliche Antwort aus der Timeline (sonst Bestätigung oder Benachrichtigung) */
  reply: boolean;
  /** Vorlage der Mail, z.B. «welcome»; null bei älteren Mails */
  template: string | null;
  /** Fehlgeschlagen, aber von einem Admin als erledigt markiert */
  dismissedAt: string | null;
  /** null = Mail ohne Vorgang (Willkommens-Mail) */
  item: { prefix: string; number: number; title: string; type: ItemType | null } | null;
}

/** Bereich im Aktionsprotokoll: Vorgänge, Portal, Verwaltung, Anmeldung und Konto */
export type AuditArea = 'items' | 'portal' | 'admin' | 'account' | 'plans';

/** Eintrag im Aktionsprotokoll (Verwaltung → Aktionsprotokoll, nur Admins) */
export interface AuditEntry {
  id: string;
  createdAt: string;
  userId: string | null;
  /** Bei fehlgeschlagener Anmeldung der eingegebene Benutzername */
  userName: string;
  /** «Als dieser Benutzer arbeiten»: der Admin dahinter */
  impersonatorName: string | null;
  area: AuditArea;
  action: string;
  /** Objekt als Text zur Zeit der Aktion */
  target: string;
  /** Vorgang mit aktuellem Titel; null ohne Vorgang oder wenn er gelöscht ist */
  item: { prefix: string; number: number; type: ItemType | null; title: string } | null;
}

/** Art einer Mail (Vorlage) mit Erklärung für die Tooltips unter Verwaltung → Ausgehende Mails */
export interface MailKind {
  key: string;
  group: 'reporter' | 'staff';
  label: string;
  /** An wen und wann (wie unter Verwaltung → E-Mail-Vorlagen) */
  description: string;
  /** Wird nicht mehr verschickt (ältere Mails) */
  retired: boolean;
  /** Aktueller Stand bei Mails, die nur eine Regel verschickt, z.B. «Derzeit keine aktive Regel …»; sonst null */
  state: string | null;
}

export interface OutgoingMailDetail extends OutgoingMail {
  /** Status «wartet»: die ältere Mail des Postfachs, auf die sie wartet */
  waitingFor: WaitingFor | null;
  text: string;
  html: string | null;
  attachments: { index: number; filename: string; contentType: string; size: number }[];
}

/** Wer das Portal nutzen darf: niemand, ausgewählte (Personen und Mitglieder der AD-Gruppe) oder alle */
export interface PortalSettings {
  access: 'none' | 'selected' | 'all';
  emails: string[];
  groupDn: string;
  /** Adresse des Portals (nur lesen, aus PUBLIC_URL) */
  url: string;
}

/** Vorbelegung des Dialogs «Als simulierte Mail …» aus einer echten Mail */
export interface SimulationDraft {
  incomingMailId: string;
  mailboxId: string | null;
  from: string;
  name: string;
  subject: string;
  text: string;
  attachments: { index: number; filename: string; contentType: string; size: number }[];
  /** Vorgang im Eingang, den die echte Mail erzeugt hat und der sich verwerfen lässt */
  discardable: { prefix: string; number: number; title: string } | null;
}

/** Gespeicherte Mail zum Anschauen (z.B. Originalmail einer Nachricht) */
export interface MailView {
  headers: { from: string; to: string[]; cc: string[]; subject: string; date: string | null };
  text: string;
  html: string | null;
  attachments: { index: number; filename: string; contentType: string; size: number }[];
}

/**
 * Ergebnis einer eingehenden Mail: neuer Vorgang, Antwort, interne Notiz (Absender nicht beteiligt), automatische
 * Antwort, ignoriert (Grund in «reason») oder Fehler (Meldung in «reason»).
 */
export type IncomingResult = 'created' | 'reply' | 'note' | 'automated' | 'ignored' | 'failed';

export interface IncomingMail {
  id: string;
  /** Abgeholt bzw. simuliert */
  createdAt: string;
  processedAt: string | null;
  /** Datum laut Mail */
  mailDate: string | null;
  mailbox: { id: string; name: string; address: string } | null;
  fromAddress: string;
  fromName: string;
  to: string[];
  cc: string[];
  subject: string;
  result: IncomingResult;
  reason: string | null;
  attempts: number;
  simulated: boolean;
  /** Name des Admins, der die Mail simuliert hat */
  simulatedBy: string | null;
  /** Im Eingang importiert von (Name), sonst null */
  importedBy: string | null;
  item: { prefix: string; number: number; title: string; type: ItemType | null } | null;
}

/** Angaben zu einer importierten Mail (Entscheid vom 10.11.2026), am Vorgang bzw. im Eintrag einer Antwort */
export interface ImportInfo {
  byId: string;
  /** Wer importiert hat */
  by: string;
  /** Sendedatum laut Mail, null = unbekannt */
  sentAt: string | null;
  /** Ursprüngliche Empfänger (An) */
  to: string[];
}

/** Vorgang zu einer importierten Mail; ohne Zugriff auf seinen Bereich ohne Kennung und Titel */
export interface MailImportItem {
  ref: string | null;
  title: string | null;
}

/** Vorschau einer Datei vor dem Import */
export interface MailImportPreview {
  file: string;
  /** Datei nicht lesbar, keine Mail oder ohne Absender */
  error: string | null;
  from: { address: string; name: string } | null;
  to: string[];
  subject: string;
  date: string | null;
  /** Absender ist in der IT: vermutlich eine Weiterleitung */
  staffSender: boolean;
  automated: boolean;
  /** Absender ist ein Postfach von Patchwork (wird ignoriert) */
  own: boolean;
  /** Schon in Patchwork */
  duplicate: MailImportItem | null;
  /** Antwort auf diesen Vorgang, sonst neuer Vorgang im Eingang */
  target: MailImportItem | null;
}

export interface MailImportRow {
  file: string;
  result: IncomingResult | 'duplicate';
  reason?: string | null;
  item: MailImportItem | null;
}

export interface IncomingMailDetail extends IncomingMail {
  text: string;
  html: string | null;
  attachments: { index: number; filename: string; contentType: string; size: number }[];
}

export interface LdapCheck {
  key: string;
  label: string;
  status: 'ok' | 'warning' | 'error' | 'skipped';
  message: string;
  /** Originalmeldung des Servers */
  detail?: string;
  /** Gruppen des Testbenutzers (DNs) */
  groups?: string[];
}

export interface LdapSettings {
  enabled: boolean;
  url: string;
  startTls: boolean;
  rejectUnauthorized: boolean;
  caCertificate: string;
  caInfo: { subject: string; issuer: string; validTo: string } | null;
  bindDn: string;
  baseDn: string;
  userFilter: string;
  nameAttribute: string;
  mailAttribute: string;
  adminGroupDn: string;
  itGroupDn: string;
  nestedGroups: boolean;
  hasBindPassword: boolean;
}

// ---------------------------------------------------------------- Etappe 3

export type RuleTrigger = 'mail_new' | 'portal_new' | 'mail_reply' | 'portal_reply';
/** Zeitgesteuerte Regel: Status (offen, beide Typen) und/oder «Wartet auf den Melder» */
export interface RuleSchedule {
  days: number;
  statusIds: string[];
  waiting: boolean;
}
export type ConditionField = 'sender' | 'subject' | 'body' | 'mailbox' | 'adGroup';
export type ConditionOperator = 'is' | 'isNot' | 'domain' | 'notDomain' | 'contains' | 'notContains' | 'member' | 'notMember';

export interface RuleCondition {
  kind: 'condition';
  field: ConditionField;
  operator: ConditionOperator;
  value: string;
}

export interface RuleGroup {
  kind: 'group';
  op: 'and' | 'or';
  children: (RuleCondition | RuleGroup)[];
}

export interface RuleActions {
  type?: ItemType;
  /** Status bei «Typ: Aufgabe» (Pflicht) */
  statusId?: string;
  priority?: Priority;
  assigneeId?: string;
  checklistTemplateId?: string;
  suppressConfirmation?: boolean;
  discard?: boolean;
  /** Zeitgesteuert, nur «Wartet auf den Melder» allein */
  remindReporter?: boolean;
  close?: boolean;
}

export interface Rule {
  id: string;
  name: string;
  active: boolean;
  position: number;
  /** Ereignisse; leer bei zeitgesteuerten Regeln */
  triggers: RuleTrigger[];
  /**
   * Zeitgesteuert: seit «days» Tagen in einem der Status «statusIds» (offene Status beider Typen) oder, mit
   * «waiting», im Status «Wartet auf den Melder» des Typs
   */
  schedule: RuleSchedule | null;
  conditions: RuleGroup;
  actions: RuleActions;
}

export interface RulePreviewHit {
  prefix: string;
  number: number;
  title: string;
  kind: 'new' | 'reply' | 'due';
  sender: string;
  at: string;
}

export interface Snippet {
  id: string;
  name: string;
  body: string;
}

/** Ansicht der Auswertungen: nur Störungen, nur Aufgaben oder alle Vorgänge (mit Eingang) */
export type ReportScope = ItemType | 'all';

/** Typische Dauer: Anzahl, Median und Durchschnitt in Stunden */
export interface DurationStats {
  count: number;
  medianHours: number | null;
  averageHours: number | null;
}

export interface Report {
  /** Name des Start-Status der Aufgaben (Standard «Backlog») */
  backlogLabel: string | null;
  totals: {
    created: number;
    /** Im Zeitraum abgeschlossen, davon «rejected» im Ablehnen-Status */
    closed: number;
    rejected: number;
    /** Jetzt offen; bei Aufgaben ohne Backlog (Start-Status), das zählt unter «backlog» */
    openNow: number;
    backlog: number;
    reopened: number;
    discarded: number;
  };
  /** «closed» ohne «rejected» */
  flow: {
    start: string;
    created: { incident: number; task: number; inbox: number };
    closed: { incident: number; task: number };
    rejected: { incident: number; task: number };
  }[];
  open: {
    inbox: number;
    byStatus: { type: ItemType; label: string; closed: boolean; count: number }[];
    /** type null = Eingang */
    byPriority: { priority: Priority; type: ItemType | null; count: number }[];
    byAssignee: { id: string | null; name: string | null; type: ItemType | null; count: number }[];
  };
  oldest: {
    total: number;
    items: { prefix: string; number: number; title: string; type: ItemType | null; status: string | null; assignee: string | null; createdAt: string }[];
  };
  overdue: { total: number; items: { prefix: string; number: number; title: string; status: string; assignee: string | null; dueDate: string }[] };
  resolution: DurationStats & { byPriority: (DurationStats & { priority: Priority })[] };
  firstReply: DurationStats;
  cycleTime: DurationStats;
  triage: DurationStats;
  topReporters: { name: string; email: string; count: number }[];
  /** Neue Vorgänge im Zeitraum nach Meldeweg; label null = ohne Angabe, type null = Eingang */
  byChannel: { label: string | null; icon: ChannelIcon | null; type: ItemType | null; count: number }[];
  /** Typ korrigiert (nur bei «Alle») */
  typeCorrections: TypeCorrections | null;
}

/** Auswertung «Typ korrigiert»: Zuweisungen im Zeitraum, die später zwischen Störung und Aufgabe wechselten */
export interface TypeCorrections {
  assigned: number;
  corrected: number;
  byPerson: { name: string; assigned: number; corrected: number }[];
  cases: {
    prefix: string;
    number: number;
    title: string;
    from: ItemType;
    to: ItemType;
    assignedBy: string;
    assignedAt: string;
    correctedBy: string;
    correctedAt: string;
  }[];
  casesTotal: number;
}

/** Hilfe zur Typwahl (Verwaltung → Allgemein): Leitfrage im Knopf, Beispiele beim Darüberfahren */
export type TypeGuide = Record<ItemType, { hint: string; examples: string[] }>;

/** Übersicht über die Werte in HelpSpot (Verwaltung → HelpSpot-Import) */
export interface HelpSpotAnalysis {
  at: string;
  total: number;
  statuses: { status: string; open: boolean; count: number }[];
  types: { value: string; count: number }[];
  openedVia: { value: string; count: number }[];
}

export interface HelpSpotImportRun {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  status: 'running' | 'done' | 'failed';
  since: string | null;
  /** Auch offene Tickets (Stichtag), sonst nur geschlossene */
  includeOpen: boolean;
  total: number;
  processed: number;
  created: number;
  updated: number;
  skipped: number;
  /** Offene Tickets, die ein Lauf nur mit geschlossenen ausgelassen hat */
  skippedOpen: number;
  failed: number;
  errors: { number: number; message: string }[];
  error: string | null;
}

export interface HelpSpotView {
  url: string;
  hasApiKey: boolean;
  analysis: HelpSpotAnalysis | null;
  /** Zuordnungen für alle Werte der Übersicht (gespeichert oder vorgeschlagen) */
  mappings: {
    types: Record<string, ItemType>;
    /** «Typ|Status|open» bzw. «…|closed» → Status in Patchwork */
    statuses: Record<string, string | null>;
    channels: Record<string, string | null>;
  };
  runs: HelpSpotImportRun[];
  /** Bereits übernommene Tickets */
  imported: number;
}

/** Vorgang, den Patchwork in der Parallelphase aus derselben Mail angelegt hat wie HelpSpot sein Ticket */
export interface HelpSpotCopy {
  copy: { id: string; prefix: string; number: number; title: string; type: ItemType | null; discarded: boolean; status: { label: string; closed: boolean } | null };
  original: { id: string; prefix: string; number: number; title: string; type: ItemType | null; status: { label: string; closed: boolean } | null };
  /** Vorschlag, welcher bleibt: die Kopie bei Aufgaben und bei Antworten oder Notizen der IT, sonst der HS-Vorgang */
  suggestion: { keep: 'copy' | 'original'; reason: 'task' | 'staffEntries' | null };
}

/* ---------- Pläne (Entscheid vom 20.11.2026), Masse in Metern, Ursprung oben links ---------- */
export type PlanPoint = [number, number];

/** Raum unter einem Stockwerk im Baum (Entscheid vom 04.12.2026) */
export interface PlanTreeRoom {
  id: string;
  name: string;
}
export interface PlanTreeFloor {
  id: string;
  name: string;
  roomCount: number;
  rooms: PlanTreeRoom[];
}
export interface PlanTreeBuilding {
  id: string;
  name: string;
  floors: PlanTreeFloor[];
}
export interface PlanTreeSite {
  id: string;
  name: string;
  buildings: PlanTreeBuilding[];
}

/** Arten der Flächen (feste Liste, Entscheid vom 20.11.2026) */
export type PlanAreaKind = 'room' | 'corridor' | 'entrance' | 'stairs' | 'elevator' | 'open' | 'shaft' | 'outdoor';
/** Fläche: Raum, Gang, Treppenhaus usw.; der Name ist nur bei Räumen Pflicht ('' = ohne Namen) */
export interface PlanArea {
  id: string;
  kind: PlanAreaKind;
  name: string;
  description: string;
  points: PlanPoint[];
}
/** Lage der Wand zu ihrer Linie: mittig oder bündig (die Dicke links bzw. rechts, in Richtung von a nach b) */
export type PlanWallAlign = 'center' | 'left' | 'right';
/** Wand: ein gerades Stück von a nach b mit Dicke in Metern (Entscheid vom 20.11.2026) */
export interface PlanWall {
  id: string;
  a: PlanPoint;
  b: PlanPoint;
  thickness: number;
  align: PlanWallAlign;
}
/** Säule: eckig (Breite × Tiefe, Drehung in Grad) oder rund (Durchmesser = Breite) */
export interface PlanPillar {
  id: string;
  shape: 'rect' | 'round';
  x: number;
  y: number;
  width: number;
  depth: number;
  rotation: number;
}
/** Türen und Öffnungen; Fenster gibt es seit 04.12.2026 nicht mehr */
export type PlanOpeningKind = 'door' | 'double' | 'opening';
/** Racks (Entscheide vom 04.12. und 08.12.2026): am Boden oder an der Wand montiert */
export type PlanRackMounting = 'floor' | 'wall';
export type PlanRackAirflow = 'frontToBack' | 'backToFront' | 'leftToRight' | 'rightToLeft' | 'bottomToTop' | 'none';
/** Seite eines Racks (vorne, hinten, links, rechts): offen, Wand oder Tür; Anschlag einer einflügligen Tür, gesehen von
 * aussen vor dieser Seite */
export type PlanRackSide = 'open' | 'wall' | 'single' | 'double';
export type PlanRackHinge = 'left' | 'right';
/** Rack: Mitte in Metern (ohne Lage noch zu platzieren), Drehung in Grad (Vorderseite vor dem Drehen unten); Masse in mm,
 * Eigen- und Maximalgewicht in kg */
export interface PlanRack {
  id: string;
  name: string;
  description: string;
  /** Modell (Entscheid vom 08.12.2026): mit Modell sind die technischen Angaben die des Modells */
  modelId: string | null;
  mounting: PlanRackMounting;
  units: number;
  numbering: 'bottom' | 'top';
  outerWidth: number;
  outerDepth: number;
  outerHeight: number;
  innerWidth: number | null;
  innerDepth: number | null;
  innerHeight: number | null;
  weight: number | null;
  maxWeight: number | null;
  airflow: PlanRackAirflow;
  frontSide: PlanRackSide;
  frontHinge: PlanRackHinge;
  backSide: PlanRackSide;
  backHinge: PlanRackHinge;
  leftSide: PlanRackSide;
  leftHinge: PlanRackHinge;
  rightSide: PlanRackSide;
  rightHinge: PlanRackHinge;
  /** Lage in Metern; null: noch zu platzieren (Entscheid vom 04.12.2026) */
  x: number | null;
  y: number | null;
  rotation: number;
}
/** Rack mit Lage im Plan */
export type PlacedRack = PlanRack & { x: number; y: number };
/** Technische Angaben eines Racks, gleich bei Rack und Modell (Entscheid vom 08.12.2026) */
export type PlanRackSpec = Omit<PlanRack, 'id' | 'name' | 'description' | 'modelId' | 'x' | 'y' | 'rotation'>;
/** Hersteller (Entscheid vom 08.12.2026), mit der Zahl seiner Modelle */
export interface Manufacturer {
  id: string;
  name: string;
  website: string;
  note: string;
  modelCount: number;
}
/** Modell eines Racks: Hersteller, Bezeichnung, Artikelnummer und technische Angaben; mit der Zahl seiner Racks */
export interface RackModel extends PlanRackSpec {
  id: string;
  manufacturerId: string;
  manufacturer: string;
  name: string;
  articleNumber: string;
  rackCount: number;
}
/** Rack in der Liste, mit Standort, Gebäude, Stockwerk und Raum (der Raum, in dem seine Mitte liegt) */
export interface PlanRackListItem extends PlanRack {
  floorId: string;
  floor: string;
  building: string;
  site: string;
  room: string | null;
  /** Modell als «Hersteller Bezeichnung» und sein Hersteller (ohne Modell null) */
  model: string | null;
  manufacturerId: string | null;
  manufacturer: string | null;
}
/** Tür oder Fenster in einer Wand: Mitte «offset» Meter nach dem Anfang a der Wand */
export interface PlanOpening {
  id: string;
  wallId: string;
  offset: number;
  width: number;
  kind: PlanOpeningKind;
  hinge: 'start' | 'end';
  side: 'left' | 'right';
  /** Zweiflüglige Tür: Breite des ersten Flügels (am Anfang der Öffnung); ohne Angabe sind beide gleich breit */
  leaf?: number;
}
export interface PlanLabel {
  id: string;
  text: string;
  x: number;
  y: number;
}
/** Plan im Hintergrund: Bild mit Massstab (Meter pro Bildpunkt) und Lage der linken oberen Ecke */
export interface PlanBackground {
  url: string;
  widthPx: number;
  heightPx: number;
  metersPerPx: number;
  x: number;
  y: number;
  calibrated: boolean;
}
export interface PlanFloor {
  id: string;
  name: string;
  site: { id: string; name: string };
  building: { id: string; name: string };
  /** Umriss des Stockwerks; null nur, solange es leer ist */
  outline: PlanPoint[] | null;
  areas: PlanArea[];
  walls: PlanWall[];
  pillars: PlanPillar[];
  openings: PlanOpening[];
  racks: PlanRack[];
  labels: PlanLabel[];
  plan: PlanBackground | null;
  /** Sichtbare Ebenen, gespeichert für alle (Entscheid vom 25.11.2026) */
  layers: PlanLayers;
  contentUpdatedAt: string;
}
/** Ebenen eines Stockwerks; der Umriss ist immer sichtbar */
export interface PlanLayers {
  plan: boolean;
  areas: boolean;
  structure: boolean;
  labels: boolean;
}
export interface PlanSearchHit {
  id: string;
  kind: PlanAreaKind;
  name: string;
  description: string;
  floorId: string;
  floor: string;
  building: string;
  site: string;
}
