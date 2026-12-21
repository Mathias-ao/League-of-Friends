/**
 * Local to one history/projection. Check before expensive decoding, add only
 * after admission. Processor upgrades change fingerprints, never Game counts.
 * Two distinct originals can still describe the same Game (different POVs).
 */
export class EvidenceIndex {
  private readonly originals = new Set<string>();
  private readonly guids = new Set<string>();

  has(original:string, guid?:string | null) {
    return this.originals.has(original) || (typeof guid === 'string' && guid.length > 0 && this.guids.has(guid));
  }

  add(original:string, guid?:string | null) {
    this.originals.add(original);
    if (typeof guid === 'string' && guid.length > 0) this.guids.add(guid);
  }
}
