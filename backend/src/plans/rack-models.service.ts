import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { InjectDb, type Db } from '../db/db.module';
import { manufacturers, planRacks, rackModels } from '../db/schema';
import { rackProblems, rackSpec, type ManufacturerInput, type RackModelInput, type RackSpec } from './plan-content';

type Tx = Pick<Db, 'select'>;

const cmp = (a: string, b: string) => a.localeCompare(b, 'de', { numeric: true });

/**
 * Hersteller und Modelle von Racks (Entscheid vom 08.12.2026). Ein Rack mit Modell übernimmt dessen technische Angaben:
 * Sie werden beim Speichern des Racks vom Modell kopiert, und eine Änderung am Modell gilt sofort für alle seine Racks.
 * Verwendete Hersteller und Modelle lassen sich nicht löschen.
 */
@Injectable()
export class RackModelsService {
  constructor(@InjectDb() private readonly db: Db) {}

  /* ---------- Hersteller ---------- */

  /** Hersteller nach Namen, mit der Zahl ihrer Modelle */
  async manufacturers() {
    const rows = await this.db
      .select({
        id: manufacturers.id,
        name: manufacturers.name,
        website: manufacturers.website,
        note: manufacturers.note,
        modelCount: sql<number>`(select count(*)::int from rack_models m where m.manufacturer_id = manufacturers.id)`,
      })
      .from(manufacturers);
    return rows.sort((a, b) => cmp(a.name, b.name));
  }

  async createManufacturer(input: ManufacturerInput) {
    await this.assertManufacturerName(input.name);
    const [row] = await this.db.insert(manufacturers).values(input).returning({ id: manufacturers.id, name: manufacturers.name });
    return row!;
  }

  async updateManufacturer(id: string, input: ManufacturerInput) {
    await this.assertManufacturerName(input.name, id);
    const [row] = await this.db
      .update(manufacturers)
      .set(input)
      .where(eq(manufacturers.id, id))
      .returning({ id: manufacturers.id, name: manufacturers.name });
    if (!row) throw new NotFoundException('Hersteller nicht gefunden');
    return row;
  }

  async deleteManufacturer(id: string) {
    const [{ count }] = (await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(rackModels)
      .where(eq(rackModels.manufacturerId, id))) as [{ count: number }];
    if (count) throw new ConflictException(`Der Hersteller hat noch ${count === 1 ? 'ein Modell' : `${count} Modelle`}. Lösche oder ändere sie zuerst.`);
    const deleted = await this.db.delete(manufacturers).where(eq(manufacturers.id, id)).returning({ id: manufacturers.id });
    if (!deleted.length) throw new NotFoundException('Hersteller nicht gefunden');
  }

  private async assertManufacturerName(name: string, exceptId?: string) {
    const [other] = await this.db
      .select({ id: manufacturers.id })
      .from(manufacturers)
      .where(and(sql`lower(${manufacturers.name}) = ${name.trim().toLowerCase()}`, exceptId ? ne(manufacturers.id, exceptId) : undefined))
      .limit(1);
    if (other) throw new ConflictException('Diesen Hersteller gibt es schon');
  }

  /* ---------- Modelle ---------- */

  /** Modelle nach Hersteller und Bezeichnung, mit der Zahl ihrer Racks */
  async models() {
    const rows = await this.db
      .select({
        id: rackModels.id,
        manufacturerId: rackModels.manufacturerId,
        manufacturer: manufacturers.name,
        name: rackModels.name,
        articleNumber: rackModels.articleNumber,
        mounting: rackModels.mounting,
        units: rackModels.units,
        numbering: rackModels.numbering,
        outerWidth: rackModels.outerWidth,
        outerDepth: rackModels.outerDepth,
        outerHeight: rackModels.outerHeight,
        innerWidth: rackModels.innerWidth,
        innerDepth: rackModels.innerDepth,
        innerHeight: rackModels.innerHeight,
        weight: rackModels.weight,
        maxWeight: rackModels.maxWeight,
        airflow: rackModels.airflow,
        frontSide: rackModels.frontSide,
        frontHinge: rackModels.frontHinge,
        backSide: rackModels.backSide,
        backHinge: rackModels.backHinge,
        leftSide: rackModels.leftSide,
        leftHinge: rackModels.leftHinge,
        rightSide: rackModels.rightSide,
        rightHinge: rackModels.rightHinge,
        rackCount: sql<number>`(select count(*)::int from plan_racks r where r.model_id = rack_models.id)`,
      })
      .from(rackModels)
      .innerJoin(manufacturers, eq(manufacturers.id, rackModels.manufacturerId));
    return rows.sort((a, b) => cmp(a.manufacturer, b.manufacturer) || cmp(a.name, b.name));
  }

  async createModel(input: RackModelInput) {
    this.assertValid(input);
    await this.assertManufacturer(input.manufacturerId);
    await this.assertModelName(input.manufacturerId, input.name);
    const [row] = await this.db.insert(rackModels).values(input).returning({ id: rackModels.id });
    return { id: row!.id, name: await this.label(row!.id) };
  }

  /** Modell ändern; die technischen Angaben gelten sofort für alle seine Racks */
  async updateModel(id: string, input: RackModelInput) {
    this.assertValid(input);
    await this.assertManufacturer(input.manufacturerId);
    await this.assertModelName(input.manufacturerId, input.name, id);
    const racks = await this.db.transaction(async (tx) => {
      const [row] = await tx.update(rackModels).set(input).where(eq(rackModels.id, id)).returning({ id: rackModels.id });
      if (!row) throw new NotFoundException('Modell nicht gefunden');
      const updated = await tx.update(planRacks).set(rackSpec(input)).where(eq(planRacks.modelId, id)).returning({ id: planRacks.id });
      return updated.length;
    });
    return { id, name: await this.label(id), racks };
  }

  async deleteModel(id: string) {
    const [{ count }] = (await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(planRacks)
      .where(eq(planRacks.modelId, id))) as [{ count: number }];
    if (count) throw new ConflictException(`Das Modell ist noch bei ${count === 1 ? 'einem Rack' : `${count} Racks`} eingetragen.`);
    const deleted = await this.db.delete(rackModels).where(eq(rackModels.id, id)).returning({ id: rackModels.id });
    if (!deleted.length) throw new NotFoundException('Modell nicht gefunden');
  }

  /** «Hersteller Bezeichnung», z.B. für das Aktionsprotokoll */
  async label(id: string): Promise<string> {
    const [row] = await this.db
      .select({ manufacturer: manufacturers.name, name: rackModels.name })
      .from(rackModels)
      .innerJoin(manufacturers, eq(manufacturers.id, rackModels.manufacturerId))
      .where(eq(rackModels.id, id))
      .limit(1);
    return row ? `${row.manufacturer} ${row.name}` : '';
  }

  /**
   * Technische Angaben der Racks mit Modell vom Modell übernehmen (beim Anlegen, Ändern und Speichern eines Stockwerks);
   * ein unbekanntes Modell lehnt der Server ab
   */
  async applyModels<T extends RackSpec & { modelId: string | null }>(tx: Tx, racks: T[]): Promise<T[]> {
    const ids = [...new Set(racks.map((r) => r.modelId).filter((id): id is string => !!id))];
    if (!ids.length) return racks;
    const models = await tx.select().from(rackModels).where(inArray(rackModels.id, ids));
    const byId = new Map(models.map((m) => [m.id, m]));
    return racks.map((r) => {
      if (!r.modelId) return r;
      const model = byId.get(r.modelId);
      if (!model) throw new BadRequestException('Das Modell eines Racks gibt es nicht mehr');
      return { ...r, ...rackSpec(model as unknown as RackSpec) };
    });
  }

  private assertValid(input: RackModelInput) {
    const problems = rackProblems(input, `Modell «${input.name}»`);
    if (problems.length) throw new BadRequestException(problems.join('; '));
  }

  private async assertManufacturer(id: string) {
    const [row] = await this.db.select({ id: manufacturers.id }).from(manufacturers).where(eq(manufacturers.id, id)).limit(1);
    if (!row) throw new BadRequestException('Hersteller nicht gefunden');
  }

  private async assertModelName(manufacturerId: string, name: string, exceptId?: string) {
    const [other] = await this.db
      .select({ id: rackModels.id })
      .from(rackModels)
      .where(
        and(
          eq(rackModels.manufacturerId, manufacturerId),
          sql`lower(${rackModels.name}) = ${name.trim().toLowerCase()}`,
          exceptId ? ne(rackModels.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    if (other) throw new ConflictException('Dieses Modell gibt es beim Hersteller schon');
  }
}
